/**
 * FOOTBALL BLITZ 2027 — Five-District Open World Map & Composite Architecture Builder
 *
 * Every building is constructed from multiple composite architectural sections
 * (base podium, main storeys, setbacks, balconies, cornices, awnings, layered roofs)
 * — never single primitive boxes — with grounded footprints, clear street entrances,
 * and connected 2.5D isometric interior scenes.
 */

import type { ClubMeta } from '../../data/football/types';
import { resolveParentScheduleSlot } from './lifeSimState';
import type {
  ArchitecturalArchetype,
  BuildingMaterialKind,
  BuildingSectionSpec,
  CityArchitectureTheme,
  InteriorSceneSpec,
  OpenWorldDistrictId,
  OpenWorldInteriorId,
  OpenWorldLifeSimState,
  OpenWorldMapData,
  RoofStyleKind,
  VehicleCategory,
  WorldBuilding,
  WorldDistrictMeta,
  WorldProp,
  WorldRoadSegment,
  WorldTrafficVehicle,
  WorldZoneSurface,
} from './types';
import { buildCityRoadNetwork } from './roadNetwork';

export const WORLD_WIDTH = 216;
export const WORLD_HEIGHT = 166;

interface BuildingBlueprintInput {
  id: string;
  name: string;
  shortLabel: string;
  district: OpenWorldDistrictId;
  archetype: ArchitecturalArchetype;
  x: number;
  y: number;
  w: number;
  d: number;
  facing: 'south' | 'north' | 'east' | 'west';
  interiorId: OpenWorldInteriorId | null;
  serviceKind: WorldBuilding['serviceKind'];
  phoneLocationId?: WorldBuilding['phoneLocationId'];
  signText?: string;
  privateEntrance?: boolean;
  clubBranded?: boolean;
  description: string;
  heightScale?: number;
  paletteIndex?: number;
}

function pickPalette(arr: string[], index: number): string {
  return arr[((index % arr.length) + arr.length) % arr.length];
}

function buildCompositeSections(
  bp: BuildingBlueprintInput,
  theme: CityArchitectureTheme,
  clubPrimary: string,
  clubAccent: string
): BuildingSectionSpec[] {
  const idx = (bp.paletteIndex ?? 0) + theme.layoutVariant;
  const hScale = bp.heightScale ?? 1;
  const wallRes = pickPalette(theme.residentialPalette, idx);
  const wallResAlt = pickPalette(theme.residentialPalette, idx + 1);
  const wallCom = pickPalette(theme.commercialPalette, idx);
  const roofMain = pickPalette(theme.roofPalette, idx);
  const roofAlt = pickPalette(theme.roofPalette, idx + 1);
  const trim = pickPalette(theme.trimPalette, idx);
  const matRes: BuildingMaterialKind = theme.primaryBrickMaterial;
  const matCom: BuildingMaterialKind = theme.commercialMaterial;
  const { w, d } = bp;

  const variantRoof: RoofStyleKind =
    theme.layoutVariant === 0
      ? 'gabled'
      : theme.layoutVariant === 1
        ? 'mansard'
        : theme.layoutVariant === 2
          ? 'hipped'
          : 'flat_cornice';

  switch (bp.archetype) {
    case 'stadium': {
      // Hero composite stadium: outer concrete concourse + club-colored upper bowl + roof canopy + corner towers
      return [
        {
          ox: 0,
          oy: 0,
          w,
          d,
          baseZ: 0,
          height: 3.2,
          material: 'concrete_panel',
          wallColor: '#7c8691',
          trimColor: trim,
          roofColor: '#56606b',
          roofStyle: 'flat_cornice',
          windowRows: 1,
          windowColsX: 6,
          windowColsY: 5,
          accentColor: clubPrimary,
        },
        {
          ox: 1.4,
          oy: 1.2,
          w: w - 2.8,
          d: d - 2.4,
          baseZ: 3.2,
          height: 5.4,
          material: 'steel_cladding',
          wallColor: clubPrimary,
          trimColor: clubAccent,
          roofColor: '#d9e0e8',
          roofStyle: 'stadium_bowl',
          windowRows: 2,
          windowColsX: 5,
          windowColsY: 4,
          hasRooftopDetails: true,
          accentColor: clubAccent,
        },
        {
          ox: w * 0.25,
          oy: d - 2.2,
          w: w * 0.5,
          d: 2.2,
          baseZ: 0,
          height: 4.5,
          material: 'modern_glass',
          wallColor: '#3a5772',
          trimColor: clubAccent,
          roofColor: clubPrimary,
          roofStyle: 'flat_cornice',
          windowRows: 2,
          windowColsX: 4,
          windowColsY: 1,
          hasAwning: true,
          awningColor: clubPrimary,
        },
      ];
    }

    case 'shopping_mall': {
      return [
        {
          ox: 0,
          oy: 0,
          w,
          d,
          baseZ: 0,
          height: 4.4 * hScale,
          material: matCom,
          wallColor: wallCom,
          trimColor: trim,
          roofColor: roofMain,
          roofStyle: 'flat_cornice',
          windowRows: 2,
          windowColsX: 6,
          windowColsY: 4,
          hasAwning: true,
          awningColor: '#b45309',
        },
        {
          ox: w * 0.18,
          oy: d * 0.16,
          w: w * 0.64,
          d: d * 0.62,
          baseZ: 4.4 * hScale,
          height: 2.8 * hScale,
          material: 'modern_glass',
          wallColor: '#4c7394',
          trimColor: '#e5edf4',
          roofColor: '#7eb2d6',
          roofStyle: 'glass_atrium',
          windowRows: 1,
          windowColsX: 4,
          windowColsY: 3,
          hasRooftopDetails: true,
        },
        {
          ox: w * 0.3,
          oy: d - 1.8,
          w: w * 0.4,
          d: 1.8,
          baseZ: 0,
          height: 5.2 * hScale,
          material: 'marble_facade',
          wallColor: trim,
          trimColor: '#d97706',
          roofColor: roofAlt,
          roofStyle: 'terraced_setback',
          windowRows: 2,
          windowColsX: 3,
          windowColsY: 1,
        },
      ];
    }

    case 'player_apartment': {
      return [
        // Ground masonry plinth with lobby & concierge canopy
        {
          ox: 0,
          oy: 0,
          w,
          d,
          baseZ: 0,
          height: 2.3,
          material: 'limestone',
          wallColor: trim,
          trimColor: '#e2dcd0',
          roofColor: roofMain,
          roofStyle: 'flat_cornice',
          windowRows: 1,
          windowColsX: 3,
          windowColsY: 2,
          hasAwning: true,
          awningColor: '#1d4ed8',
        },
        // Main residential floors with recessed windows & balconies
        {
          ox: 0.35,
          oy: 0.35,
          w: w - 0.7,
          d: d - 0.7,
          baseZ: 2.3,
          height: 5.4 * hScale,
          material: matRes,
          wallColor: wallRes,
          trimColor: trim,
          roofColor: roofMain,
          roofStyle: variantRoof,
          windowRows: 3,
          windowColsX: 3,
          windowColsY: 2,
          hasBalconies: true,
        },
        // Penthouse setback terrace
        {
          ox: 1.4,
          oy: 1.1,
          w: w - 2.8,
          d: d - 2.4,
          baseZ: 2.3 + 5.4 * hScale,
          height: 2.2,
          material: 'modern_glass',
          wallColor: '#4e6980',
          trimColor: trim,
          roofColor: roofAlt,
          roofStyle: 'terraced_setback',
          windowRows: 1,
          windowColsX: 2,
          windowColsY: 1,
          hasRooftopDetails: true,
        },
      ];
    }

    case 'luxury_tower':
    case 'luxury_hotel':
    case 'office_tower': {
      const towerH = (bp.archetype === 'luxury_hotel' ? 9.8 : 8.6) * hScale;
      return [
        {
          ox: 0,
          oy: 0,
          w,
          d,
          baseZ: 0,
          height: 2.8,
          material: 'marble_facade',
          wallColor: trim,
          trimColor: '#d4af37',
          roofColor: roofMain,
          roofStyle: 'flat_cornice',
          windowRows: 1,
          windowColsX: 4,
          windowColsY: 3,
          hasAwning: true,
          awningColor: bp.archetype === 'luxury_hotel' ? '#7c2d12' : '#1e3a5f',
        },
        {
          ox: 0.6,
          oy: 0.5,
          w: w - 1.2,
          d: d - 1.0,
          baseZ: 2.8,
          height: towerH * 0.68,
          material: bp.archetype === 'office_tower' ? 'modern_glass' : matCom,
          wallColor: wallCom,
          trimColor: trim,
          roofColor: roofMain,
          roofStyle: 'flat_cornice',
          windowRows: 4,
          windowColsX: 4,
          windowColsY: 3,
          hasBalconies: bp.archetype !== 'office_tower',
        },
        {
          ox: 1.5,
          oy: 1.2,
          w: w - 3.0,
          d: d - 2.4,
          baseZ: 2.8 + towerH * 0.68,
          height: towerH * 0.32,
          material: 'modern_glass',
          wallColor: '#4a6b87',
          trimColor: trim,
          roofColor: roofAlt,
          roofStyle: 'terraced_setback',
          windowRows: 2,
          windowColsX: 3,
          windowColsY: 2,
          hasRooftopDetails: true,
        },
      ];
    }

    case 'indoor_dome':
    case 'sports_arena': {
      return [
        {
          ox: 0,
          oy: 0,
          w,
          d,
          baseZ: 0,
          height: 3.4,
          material: 'concrete_panel',
          wallColor: wallCom,
          trimColor: trim,
          roofColor: '#cfd8e3',
          roofStyle: 'dome',
          windowRows: 1,
          windowColsX: 4,
          windowColsY: 3,
          accentColor: bp.clubBranded ? clubPrimary : '#0284c7',
        },
        {
          ox: w * 0.15,
          oy: d - 1.8,
          w: w * 0.7,
          d: 1.8,
          baseZ: 0,
          height: 2.8,
          material: 'modern_glass',
          wallColor: '#3f6382',
          trimColor: trim,
          roofColor: bp.clubBranded ? clubPrimary : '#0369a1',
          roofStyle: 'flat_cornice',
          windowRows: 1,
          windowColsX: 3,
          windowColsY: 1,
          hasAwning: true,
          awningColor: bp.clubBranded ? clubPrimary : '#0284c7',
        },
      ];
    }

    case 'car_showroom': {
      return [
        {
          ox: 0,
          oy: 0,
          w,
          d,
          baseZ: 0,
          height: 4.1,
          material: 'modern_glass',
          wallColor: '#3f5f7a',
          trimColor: '#e2e8f0',
          roofColor: '#2c3642',
          roofStyle: 'flat_cornice',
          windowRows: 2,
          windowColsX: 5,
          windowColsY: 3,
          hasAwning: true,
          awningColor: '#dc2626',
        },
        {
          ox: w * 0.52,
          oy: 0.4,
          w: w * 0.44,
          d: d - 0.8,
          baseZ: 4.1,
          height: 2.1,
          material: 'steel_cladding',
          wallColor: '#52606e',
          trimColor: '#f8fafc',
          roofColor: '#374151',
          roofStyle: 'terraced_setback',
          windowRows: 1,
          windowColsX: 2,
          windowColsY: 2,
          hasRooftopDetails: true,
        },
      ];
    }

    case 'training_complex':
    case 'club_hq':
    case 'medical_centre': {
      const accent = bp.clubBranded ? clubPrimary : '#0f766e';
      return [
        {
          ox: 0,
          oy: 0,
          w: w * 0.62,
          d,
          baseZ: 0,
          height: 4.6 * hScale,
          material: matCom,
          wallColor: wallCom,
          trimColor: trim,
          roofColor: roofMain,
          roofStyle: 'flat_cornice',
          windowRows: 2,
          windowColsX: 3,
          windowColsY: 3,
          hasRooftopDetails: true,
          accentColor: accent,
        },
        {
          ox: w * 0.58,
          oy: 0.6,
          w: w * 0.42,
          d: d - 1.2,
          baseZ: 0,
          height: 3.4 * hScale,
          material: 'modern_glass',
          wallColor: '#486c8a',
          trimColor: trim,
          roofColor: accent,
          roofStyle: 'terraced_setback',
          windowRows: 2,
          windowColsX: 2,
          windowColsY: 2,
          hasAwning: true,
          awningColor: accent,
        },
      ];
    }

    case 'detached_house': {
      return [
        {
          ox: 0,
          oy: 0.6,
          w: w * 0.68,
          d: d - 0.6,
          baseZ: 0,
          height: 3.6,
          material: matRes,
          wallColor: wallRes,
          trimColor: trim,
          roofColor: roofMain,
          roofStyle: 'gabled',
          windowRows: 2,
          windowColsX: 2,
          windowColsY: 2,
          hasBalconies: theme.layoutVariant >= 2,
        },
        {
          ox: w * 0.65,
          oy: 1.2,
          w: w * 0.35,
          d: d - 1.6,
          baseZ: 0,
          height: 2.5,
          material: matRes,
          wallColor: wallResAlt,
          trimColor: trim,
          roofColor: roofAlt,
          roofStyle: 'hipped',
          windowRows: 1,
          windowColsX: 1,
          windowColsY: 1,
          hasAwning: true,
          awningColor: roofMain,
        },
      ];
    }

    case 'cafe_bistro':
    case 'shop_row':
    case 'supermarket': {
      const awningPalette = ['#b91c1c', '#15803d', '#1d4ed8', '#b45309', '#6d28d9'];
      const awning = pickPalette(awningPalette, idx);
      return [
        // Ground retail shopfront with awning & recessed glazing
        {
          ox: 0,
          oy: 0,
          w,
          d,
          baseZ: 0,
          height: 2.5,
          material: 'limestone',
          wallColor: trim,
          trimColor: '#e7e2d7',
          roofColor: roofMain,
          roofStyle: 'flat_cornice',
          windowRows: 1,
          windowColsX: 4,
          windowColsY: 2,
          hasAwning: true,
          awningColor: awning,
        },
        // Upper architectural storeys (asymmetric width for urban skyline variety)
        {
          ox: 0.25,
          oy: 0.25,
          w: bp.archetype === 'supermarket' ? w * 0.55 : w - 0.5,
          d: d - 0.5,
          baseZ: 2.5,
          height: (bp.archetype === 'supermarket' ? 1.9 : 3.2) * hScale,
          material: matRes,
          wallColor: wallRes,
          trimColor: trim,
          roofColor: roofMain,
          roofStyle: bp.archetype === 'supermarket' ? 'flat_cornice' : variantRoof,
          windowRows: bp.archetype === 'supermarket' ? 1 : 2,
          windowColsX: 3,
          windowColsY: 2,
          hasBalconies: bp.archetype !== 'supermarket',
          hasRooftopDetails: true,
        },
      ];
    }

    case 'park_pavilion': {
      return [
        {
          ox: 0,
          oy: 0,
          w,
          d,
          baseZ: 0,
          height: 2.7,
          material: 'timber_stone',
          wallColor: '#c9b393',
          trimColor: '#f3ede0',
          roofColor: roofMain,
          roofStyle: 'hipped',
          windowRows: 1,
          windowColsX: 3,
          windowColsY: 2,
          hasAwning: true,
          awningColor: '#15803d',
        },
        {
          ox: w * 0.25,
          oy: d * 0.2,
          w: w * 0.5,
          d: d * 0.6,
          baseZ: 2.7,
          height: 1.5,
          material: 'modern_glass',
          wallColor: '#5c819c',
          trimColor: '#f3ede0',
          roofColor: roofAlt,
          roofStyle: 'gabled',
          windowRows: 1,
          windowColsX: 2,
          windowColsY: 1,
        },
      ];
    }

    case 'transit_station': {
      return [
        {
          ox: 0,
          oy: 0,
          w,
          d,
          baseZ: 0,
          height: 3.3,
          material: 'limestone',
          wallColor: trim,
          trimColor: '#334155',
          roofColor: '#475569',
          roofStyle: 'glass_atrium',
          windowRows: 1,
          windowColsX: 5,
          windowColsY: 2,
          hasAwning: true,
          awningColor: theme.busColor,
        },
        {
          ox: w * 0.36,
          oy: 0.4,
          w: w * 0.28,
          d: d * 0.55,
          baseZ: 3.3,
          height: 3.2,
          material: matRes,
          wallColor: wallCom,
          trimColor: trim,
          roofColor: roofMain,
          roofStyle: 'hipped',
          windowRows: 1,
          windowColsX: 1,
          windowColsY: 1,
          hasRooftopDetails: true,
        },
      ];
    }

    case 'cinema_arcade':
    case 'agency_hq':
    case 'media_studio':
    default: {
      // Composite residential terrace / civic / media building with main wing + stepped corner block
      return [
        {
          ox: 0,
          oy: 0,
          w: w * 0.65,
          d,
          baseZ: 0,
          height: 5.2 * hScale,
          material: bp.district === 'residential' ? matRes : matCom,
          wallColor: bp.district === 'residential' ? wallRes : wallCom,
          trimColor: trim,
          roofColor: roofMain,
          roofStyle: variantRoof,
          windowRows: 3,
          windowColsX: 3,
          windowColsY: 2,
          hasBalconies: bp.district === 'residential',
          hasAwning: bp.archetype === 'cinema_arcade',
          awningColor: '#991b1b',
        },
        {
          ox: w * 0.62,
          oy: 0.5,
          w: w * 0.38,
          d: d - 0.8,
          baseZ: 0,
          height: 3.8 * hScale,
          material: bp.archetype === 'media_studio' ? 'modern_glass' : matRes,
          wallColor: wallResAlt,
          trimColor: trim,
          roofColor: roofAlt,
          roofStyle: 'flat_cornice',
          windowRows: 2,
          windowColsX: 2,
          windowColsY: 2,
          hasRooftopDetails: true,
        },
      ];
    }
  }
}

function finalizeBuilding(
  bp: BuildingBlueprintInput,
  theme: CityArchitectureTheme,
  clubPrimary: string,
  clubAccent: string
): WorldBuilding {
  const entranceOffset = 1.8;
  let ex = bp.x + bp.w * 0.5;
  let ey = bp.y + bp.d + entranceOffset;
  if (bp.facing === 'north') {
    ex = bp.x + bp.w * 0.5;
    ey = bp.y - entranceOffset;
  } else if (bp.facing === 'east') {
    ex = bp.x + bp.w + entranceOffset;
    ey = bp.y + bp.d * 0.5;
  } else if (bp.facing === 'west') {
    ex = bp.x - entranceOffset;
    ey = bp.y + bp.d * 0.5;
  }

  return {
    id: bp.id,
    name: bp.name,
    shortLabel: bp.shortLabel,
    district: bp.district,
    archetype: bp.archetype,
    x: bp.x,
    y: bp.y,
    w: bp.w,
    d: bp.d,
    collision: {
      minX: bp.x,
      minY: bp.y,
      maxX: bp.x + bp.w,
      maxY: bp.y + bp.d,
    },
    entrance: {
      x: ex,
      y: ey,
      facing: bp.facing,
      radius: bp.archetype === 'stadium' ? 4.8 : 3.4,
    },
    sections: buildCompositeSections(bp, theme, clubPrimary, clubAccent),
    interiorId: bp.interiorId,
    phoneLocationId: bp.phoneLocationId,
    serviceKind: bp.serviceKind,
    signText: bp.signText ?? bp.shortLabel,
    privateEntrance: bp.privateEntrance,
    clubBranded: bp.clubBranded,
    description: bp.description,
  };
}

/**
 * Generates the complete, collision-checked 5-district fictional city map
 * themed to the player's current club & country.
 */
export function buildOpenWorldCityMap(
  theme: CityArchitectureTheme,
  club?: ClubMeta | null
): OpenWorldMapData {
  const clubName = club?.name ?? 'Club';
  const clubPrimary = club?.homeKit.jersey ?? club?.badge.primary ?? '#1d4ed8';
  const clubAccent = club?.homeKit.accent ?? club?.badge.accent ?? '#facc15';
  const stadiumName = club?.stadium ?? `${theme.cityName} Arena`;

  const districts: Record<OpenWorldDistrictId, WorldDistrictMeta> = {
    residential: {
      id: 'residential',
      customName: theme.districtNames.residential,
      subtitle: 'Residential Neighbourhood · Home & Local Shops',
      bounds: { minX: 0, minY: 0, maxX: 60, maxY: 94 },
      spawnPoint: { x: 18, y: 24 },
      accentColor: '#38bdf8',
    },
    football: {
      id: 'football',
      customName: theme.districtNames.football,
      subtitle: 'Football District · Stadium, Training & Club HQ',
      bounds: { minX: 142, minY: 0, maxX: WORLD_WIDTH, maxY: 96 },
      spawnPoint: { x: 158, y: 62 },
      accentColor: '#22c55e',
    },
    city_centre: {
      id: 'city_centre',
      customName: theme.districtNames.city_centre,
      subtitle: 'City Centre · Mall, Dining, Showrooms & Agencies',
      bounds: { minX: 60, minY: 0, maxX: 142, maxY: 120 },
      spawnPoint: { x: 100, y: 62 },
      accentColor: '#f59e0b',
    },
    local_sports: {
      id: 'local_sports',
      customName: theme.districtNames.local_sports,
      subtitle: 'Local Sports District · 5-a-Side, Cages & Community Courts',
      bounds: { minX: 120, minY: 96, maxX: WORLD_WIDTH, maxY: WORLD_HEIGHT },
      spawnPoint: { x: 150, y: 122 },
      accentColor: '#f97316',
    },
    recreation: {
      id: 'recreation',
      customName: theme.districtNames.recreation,
      subtitle: 'Recreation District · Park, Lake, Gardens & Cafés',
      bounds: { minX: 0, minY: 94, maxX: 120, maxY: WORLD_HEIGHT },
      spawnPoint: { x: 54, y: 122 },
      accentColor: '#10b981',
    },
  };

  // Connected country-aware road network, intersections, roundabout, crossings, bays, signs & fleet
  const roadNetwork = buildCityRoadNetwork(theme, club);
  const roads = roadNetwork.roads;

  // Ground zones (parks, lake, pitches, courts, plazas, car parks)
  const zones: WorldZoneSurface[] = [
    // Residential District local park + neighbourhood 3v3 court
    { id: 'zone-res-park', district: 'residential', kind: 'grass_park', x: 6, y: 76, w: 20, d: 16, label: 'Neighbourhood Park' },
    { id: 'zone-res-street-court', district: 'residential', kind: 'street_cage', x: 9, y: 79, w: 14, d: 10, label: 'Neighbourhood 3v3 Court', interactiveId: 'street_cage', activityId: 'street_3v3' },
    // Football District supporter plaza + outdoor training pitches + car park
    { id: 'zone-supporters-plaza', district: 'football', kind: 'plaza_stone', x: 149, y: 34, w: 18, d: 12, label: "Supporters' Fan Plaza" },
    { id: 'zone-training-pitch-1', district: 'football', kind: 'pitch_turf', x: 182, y: 36, w: 26, d: 16, label: 'First-Team Training Pitch 1', interactiveId: 'training_pitch' },
    { id: 'zone-training-pitch-2', district: 'football', kind: 'pitch_turf', x: 182, y: 54, w: 26, d: 10, label: 'Academy Training Pitch' },
    { id: 'zone-stadium-parking', district: 'football', kind: 'parking_lot', x: 149, y: 50, w: 14, d: 13, label: 'Players Car Park' },
    // City Centre Public Square + Freestyle Juggling Plaza
    { id: 'zone-city-square', district: 'city_centre', kind: 'plaza_stone', x: 86, y: 44, w: 28, d: 18, label: `${theme.districtNames.city_centre} Square` },
    { id: 'zone-freestyle-plaza', district: 'city_centre', kind: 'skill_arena', x: 92, y: 55, w: 16, d: 7, label: 'City Square Freestyle & Juggling', interactiveId: 'freestyle_square', activityId: 'juggling_challenge' },
    // Local Sports District facilities (fenced 5v5 turf, 3v3 concrete cage, skill zone, basketball, track)
    { id: 'zone-five-a-side', district: 'local_sports', kind: 'pitch_turf', x: 149, y: 122, w: 20, d: 14, label: '5v5 Street Football Pitch', interactiveId: 'five_a_side', activityId: 'street_5v5' },
    { id: 'zone-street-cage', district: 'local_sports', kind: 'street_cage', x: 172, y: 122, w: 15, d: 12, label: '3v3 Concrete Street Cage', interactiveId: 'street_cage', activityId: 'street_3v3' },
    { id: 'zone-bball-courts', district: 'local_sports', kind: 'basketball_court', x: 190, y: 122, w: 18, d: 12, label: 'Outdoor Basketball Courts', interactiveId: 'sports_basketball', activityId: 'basketball_shoot' },
    { id: 'zone-tennis-courts', district: 'local_sports', kind: 'tennis_court', x: 190, y: 138, w: 18, d: 12, label: 'Agility & Reaction Arena', interactiveId: 'tennis_courts', activityId: 'reaction_challenge' },
    { id: 'zone-running-track', district: 'local_sports', kind: 'running_track', x: 149, y: 140, w: 22, d: 16, label: 'Community 100m Running Track', interactiveId: 'running_track', activityId: 'sprint_race' },
    { id: 'zone-skate-park', district: 'local_sports', kind: 'skate_park', x: 173, y: 138, w: 14, d: 14, label: 'Urban Freestyle & Keepy-Uppies', interactiveId: 'skate_park', activityId: 'keepy_uppies' },
    { id: 'zone-amateur-pitch', district: 'local_sports', kind: 'pitch_turf', x: 124, y: 122, w: 12, d: 22, label: 'Penalty & Crossbar Pitch', interactiveId: 'amateur_club', activityId: 'penalty_shootout' },
    { id: 'zone-skill-arena', district: 'local_sports', kind: 'skill_arena', x: 124, y: 146, w: 20, d: 10, label: 'Target Practice & Crossbar Zone', interactiveId: 'skill_arena', activityId: 'target_practice' },
    // Recreation District park, lake, chess terrace, board-game pavilion, gardens, basketball
    // Strictly split around road-west-ave (x: 56..64) so NO park/board-game zone overlaps traffic lanes
    { id: 'zone-main-park', district: 'recreation', kind: 'grass_park', x: 6, y: 121, w: 48, d: 40, label: theme.districtNames.recreation },
    { id: 'zone-east-park', district: 'recreation', kind: 'grass_park', x: 66, y: 121, w: 48, d: 40, label: 'East Park Gardens & Pavilion' },
    { id: 'zone-rec-lake', district: 'recreation', kind: 'lake_water', x: 25, y: 126, w: 24, d: 22, label: 'Mirror Lake', solidWater: true },
    { id: 'zone-chess-plaza', district: 'recreation', kind: 'chess_plaza', x: 9, y: 128, w: 13, d: 13, label: 'Park Chess Terrace', interactiveId: 'chess_plaza', activityId: 'chess' },
    { id: 'zone-botanical-gardens', district: 'recreation', kind: 'garden_beds', x: 67, y: 124, w: 11, d: 14, label: 'Public Botanical Gardens', interactiveId: 'public_gardens', activityId: 'chess' },
    { id: 'zone-picnic-lawn', district: 'recreation', kind: 'picnic_lawn', x: 67, y: 141, w: 11, d: 11, label: 'East Park Picnic Lawn', interactiveId: 'picnic_area', activityId: 'snakes_ladders' },
    { id: 'zone-board-pavilion', district: 'recreation', kind: 'board_game_pavilion', x: 80, y: 140, w: 14, d: 12, label: 'Snakes & Ladders Pavilion', interactiveId: 'board_game_pavilion', activityId: 'snakes_ladders' },
    { id: 'zone-rec-bball', district: 'recreation', kind: 'basketball_court', x: 80, y: 124, w: 14, d: 12, label: 'Park Basketball Court', interactiveId: 'park_basketball', activityId: 'basketball_shoot' },
  ];

  // Composite architectural buildings across all 5 districts + professional/lifestyle venues
  const blueprints: BuildingBlueprintInput[] = [
    // ================= DISTRICT A: RESIDENTIAL =================
    {
      id: 'bldg-player-apartment',
      name: `${theme.districtNames.residential} Player Residence`,
      shortLabel: 'My Apartment',
      district: 'residential',
      archetype: 'player_apartment',
      x: 8,
      y: 8,
      w: 15,
      d: 12,
      facing: 'south',
      interiorId: 'apartment',
      phoneLocationId: 'apartment',
      serviceKind: 'residence',
      privateEntrance: true,
      description: 'Your personal home base with lounge, bedroom, recovery corner, and security panel.',
      paletteIndex: 0,
    },
    {
      id: 'bldg-luxury-apartments',
      name: 'Belvedere Residences Tower',
      shortLabel: 'Luxury Flats',
      district: 'residential',
      archetype: 'luxury_tower',
      x: 35,
      y: 7,
      w: 16,
      d: 13,
      facing: 'south',
      interiorId: 'property_agency',
      serviceKind: 'residential_neighbour',
      description: 'Upscale gated apartments inhabited by teammates, local professionals, and neighbours.',
      heightScale: 1.05,
      paletteIndex: 2,
    },
    {
      id: 'bldg-terraced-homes',
      name: `${theme.districtNames.residential} Terraces`,
      shortLabel: 'Neighbour Homes',
      district: 'residential',
      archetype: 'residential_terrace',
      x: 8,
      y: 35,
      w: 16,
      d: 11,
      facing: 'north',
      interiorId: null,
      serviceKind: 'residential_neighbour',
      description: 'Characterful local residences where neighbours greet you on morning walks.',
      paletteIndex: 1,
    },
    {
      id: 'bldg-detached-house',
      name: 'Oakwood Corner House',
      shortLabel: 'Family House',
      district: 'residential',
      archetype: 'detached_house',
      x: 8,
      y: 50,
      w: 15,
      d: 11,
      facing: 'south',
      interiorId: null,
      serviceKind: 'residential_neighbour',
      description: 'Detached residential home with private garden hedge.',
      paletteIndex: 3,
    },
    {
      id: 'bldg-supermarket',
      name: 'FreshMart Supermarket & Convenience',
      shortLabel: 'Supermarket',
      district: 'residential',
      archetype: 'supermarket',
      x: 35,
      y: 35,
      w: 17,
      d: 11,
      facing: 'north',
      interiorId: 'supermarket',
      serviceKind: 'supermarket',
      description: 'Stock up on athletic nutrition, fresh groceries, and everyday household essentials.',
      paletteIndex: 1,
    },
    {
      id: 'bldg-barbershop',
      name: 'Crown Cutz Barbershop & Salon',
      shortLabel: 'Barbershop',
      district: 'residential',
      archetype: 'shop_row',
      x: 35,
      y: 50,
      w: 10,
      d: 10,
      facing: 'south',
      interiorId: 'barbershop',
      serviceKind: 'barbershop',
      description: 'Sharp matchday fades, grooming, and local football banter.',
      paletteIndex: 2,
    },
    {
      id: 'bldg-local-cafe',
      name: theme.cafeCultureLabel,
      shortLabel: 'Local Café',
      district: 'residential',
      archetype: 'cafe_bistro',
      x: 46,
      y: 50,
      w: 8,
      d: 10,
      facing: 'south',
      interiorId: 'cafe_restaurant',
      phoneLocationId: 'downtown_dining',
      serviceKind: 'cafe',
      description: 'Warm neighbourhood café and bistro to meet friends, neighbours, or unwind.',
      paletteIndex: 0,
    },
    {
      id: 'bldg-laundry-gym',
      name: 'Corner Laundry & Neighbourhood Gym',
      shortLabel: 'Gym & Laundry',
      district: 'residential',
      archetype: 'shop_row',
      x: 35,
      y: 77,
      w: 17,
      d: 11,
      facing: 'north',
      interiorId: 'sports_centre',
      serviceKind: 'gym',
      description: 'Local fitness studio and express laundry service on your doorstep.',
      paletteIndex: 3,
    },

    // ================= DISTRICT B: FOOTBALL DISTRICT =================
    {
      id: 'bldg-main-stadium',
      name: stadiumName,
      shortLabel: 'Main Stadium',
      district: 'football',
      archetype: 'stadium',
      x: 150,
      y: 5,
      w: 32,
      d: 20,
      facing: 'south',
      interiorId: 'stadium',
      phoneLocationId: 'stadium',
      serviceKind: 'stadium',
      clubBranded: true,
      privateEntrance: true,
      description: `Home stadium of ${clubName}. Enter on matchdays, visit the players' tunnel, or greet fans.`,
      paletteIndex: 0,
    },
    {
      id: 'bldg-training-complex',
      name: `${clubName} Training Complex`,
      shortLabel: 'Training Complex',
      district: 'football',
      archetype: 'training_complex',
      x: 186,
      y: 6,
      w: 22,
      d: 15,
      facing: 'south',
      interiorId: 'training_complex',
      phoneLocationId: 'training_ground',
      serviceKind: 'training_ground',
      clubBranded: true,
      description: 'First-team training hub, tactical briefing rooms, pro gym, and pitch access.',
      paletteIndex: 1,
    },
    {
      id: 'bldg-indoor-dome',
      name: 'Indoor Performance Dome & Pro Gym',
      shortLabel: 'Indoor Dome',
      district: 'football',
      archetype: 'indoor_dome',
      x: 168,
      y: 35,
      w: 12,
      d: 12,
      facing: 'west',
      interiorId: 'training_complex',
      serviceKind: 'indoor_training',
      clubBranded: true,
      description: 'All-weather indoor pitch and strength-and-conditioning performance lab.',
      paletteIndex: 2,
    },
    {
      id: 'bldg-medical-rehab',
      name: 'Club Medical & Rehabilitation Centre',
      shortLabel: 'Medical & Rehab',
      district: 'football',
      archetype: 'medical_centre',
      x: 149,
      y: 77,
      w: 17,
      d: 12,
      facing: 'north',
      interiorId: 'training_complex',
      serviceKind: 'medical_rehab',
      clubBranded: true,
      description: 'Cryotherapy chambers, sports physiotherapy, hydro-recovery, and fitness checks.',
      paletteIndex: 0,
    },
    {
      id: 'bldg-club-offices',
      name: `${clubName} HQ & Merchandise Store`,
      shortLabel: 'Club HQ & Shop',
      district: 'football',
      archetype: 'club_hq',
      x: 169,
      y: 77,
      w: 18,
      d: 12,
      facing: 'north',
      interiorId: 'agent_office',
      phoneLocationId: 'club_hq',
      serviceKind: 'club_offices',
      clubBranded: true,
      description: 'Club executive offices, official shirt store, and youth academy administration.',
      paletteIndex: 2,
    },
    {
      id: 'bldg-media-fa',
      name: 'Broadcast Media Centre & FA National Wing',
      shortLabel: 'Media & FA HQ',
      district: 'football',
      archetype: 'media_studio',
      x: 190,
      y: 77,
      w: 19,
      d: 12,
      facing: 'north',
      interiorId: 'media_centre',
      serviceKind: 'media_centre',
      description: 'Press conference auditorium, interview studios, and National Team FA offices.',
      paletteIndex: 3,
    },

    // ================= DISTRICT C: CITY CENTRE =================
    {
      id: 'bldg-shopping-mall',
      name: `${theme.cityName} Grand Shopping Mall`,
      shortLabel: 'Shopping Mall',
      district: 'city_centre',
      archetype: 'shopping_mall',
      x: 68,
      y: 6,
      w: 26,
      d: 16,
      facing: 'south',
      interiorId: 'shopping_mall',
      phoneLocationId: 'mall_electronics',
      serviceKind: 'shopping_mall',
      description: 'Flagship mall with electronics, sportswear, football boots, fashion, jewellery, and food court.',
      paletteIndex: 0,
    },
    {
      id: 'bldg-car-showroom',
      name: 'Apex Motors Luxury Car Showroom',
      shortLabel: 'Car Showroom',
      district: 'city_centre',
      archetype: 'car_showroom',
      x: 98,
      y: 6,
      w: 18,
      d: 15,
      facing: 'south',
      interiorId: 'car_showroom',
      serviceKind: 'car_showroom',
      description: 'Inspect hatchbacks, executive sedans, luxury SUVs, sports coupes, and V12 supercars.',
      paletteIndex: 1,
    },
    {
      id: 'bldg-property-agency',
      name: 'Sovereign Estates Property Agency',
      shortLabel: 'Property Agency',
      district: 'city_centre',
      archetype: 'agency_hq',
      x: 119,
      y: 6,
      w: 16,
      d: 15,
      facing: 'south',
      interiorId: 'property_agency',
      serviceKind: 'property_agency',
      description: 'Buy apartments, family villas, estates, and manage rental income properties.',
      paletteIndex: 2,
    },
    {
      id: 'bldg-agent-office',
      name: 'ProLine Player Agent & Management HQ',
      shortLabel: 'Agent Office',
      district: 'city_centre',
      archetype: 'office_tower',
      x: 68,
      y: 35,
      w: 15,
      d: 13,
      facing: 'south',
      interiorId: 'agent_office',
      serviceKind: 'agent_office',
      description: 'Meet your agent for contract renewals, transfer strategy, and career negotiations.',
      heightScale: 0.95,
      paletteIndex: 3,
    },
    {
      id: 'bldg-sponsorship-hq',
      name: 'Vanguard Brand & Sponsorship HQ',
      shortLabel: 'Sponsors HQ',
      district: 'city_centre',
      archetype: 'office_tower',
      x: 117,
      y: 35,
      w: 17,
      d: 13,
      facing: 'south',
      interiorId: 'sponsorship_hq',
      serviceKind: 'sponsorship_hq',
      description: 'Endorsement headquarters, commercial photo studio, and global brand partnerships.',
      heightScale: 1.0,
      paletteIndex: 0,
    },
    {
      id: 'bldg-fashion-boots',
      name: 'Atelier Fashion, Boots & Jewellery Arcade',
      shortLabel: 'Fashion & Boots',
      district: 'city_centre',
      archetype: 'shop_row',
      x: 68,
      y: 52,
      w: 15,
      d: 10,
      facing: 'south',
      interiorId: 'shopping_mall',
      serviceKind: 'sportswear_boots',
      description: 'Designer suits, Swiss watches, custom football boots, and luxury furniture displays.',
      paletteIndex: 1,
    },
    {
      id: 'bldg-luxury-dining',
      name: 'Étoile Luxury Restaurant & City Hotel',
      shortLabel: 'Hotel & Dining',
      district: 'city_centre',
      archetype: 'luxury_hotel',
      x: 117,
      y: 52,
      w: 17,
      d: 10,
      facing: 'south',
      interiorId: 'luxury_hotel',
      phoneLocationId: 'downtown_dining',
      serviceKind: 'luxury_restaurant',
      privateEntrance: true,
      description: 'Five-star hotel, private dining room, gala event venue, and VIP entrance.',
      paletteIndex: 2,
    },
    {
      id: 'bldg-cinema-arcade',
      name: 'Grand Cinema, Arcade & Bowling Centre',
      shortLabel: 'Cinema & Arcade',
      district: 'city_centre',
      archetype: 'cinema_arcade',
      x: 68,
      y: 77,
      w: 23,
      d: 14,
      facing: 'north',
      interiorId: 'cafe_restaurant',
      serviceKind: 'cinema_entertainment',
      description: 'Catch a film, challenge teammates at bowling or the arcade, and grab fast food.',
      paletteIndex: 3,
    },
    {
      id: 'bldg-central-station',
      name: `${theme.cityName} Central Station (${theme.transitName})`,
      shortLabel: 'Central Station',
      district: 'city_centre',
      archetype: 'transit_station',
      x: 108,
      y: 77,
      w: 26,
      d: 14,
      facing: 'north',
      interiorId: null,
      serviceKind: 'transit_station',
      description: `Main city transit hub for ${theme.transitName}, regional trains, and express taxis.`,
      paletteIndex: 0,
    },
    {
      id: 'bldg-electronics-furniture',
      name: 'Pulse Electronics, Furniture & Photo Studio',
      shortLabel: 'Tech & Studio',
      district: 'city_centre',
      archetype: 'shop_row',
      x: 68,
      y: 95,
      w: 25,
      d: 12,
      facing: 'south',
      interiorId: 'shopping_mall',
      phoneLocationId: 'mall_electronics',
      serviceKind: 'electronics_store',
      description: 'Smartphones, OLED TVs, consoles, interior furnishings, and pro portrait studio.',
      paletteIndex: 2,
    },
    {
      id: 'bldg-fa-event-hall',
      name: 'National Football Association & Event Hall',
      shortLabel: 'FA & Gala Hall',
      district: 'city_centre',
      archetype: 'agency_hq',
      x: 108,
      y: 95,
      w: 25,
      d: 12,
      facing: 'south',
      interiorId: 'fa_hq',
      serviceKind: 'fa_hq',
      description: 'National football federation headquarters, awards gala hall, and international camp desk.',
      paletteIndex: 1,
    },

    // ================= DISTRICT D: LOCAL SPORTS DISTRICT =================
    {
      id: 'bldg-indoor-sports-centre',
      name: 'Community Sports Arena & Swimming Centre',
      shortLabel: 'Sports & Pool',
      district: 'local_sports',
      archetype: 'sports_arena',
      x: 150,
      y: 97,
      w: 24,
      d: 12,
      facing: 'south',
      interiorId: 'sports_centre',
      serviceKind: 'sports_centre',
      description: 'Indoor 5-a-side arena, Olympic lap pool, and community fitness centre.',
      paletteIndex: 0,
    },
    {
      id: 'bldg-amateur-clubhouse',
      name: `${theme.cityName} Wanderers Amateur FC`,
      shortLabel: 'Amateur FC',
      district: 'local_sports',
      archetype: 'park_pavilion',
      x: 180,
      y: 97,
      w: 22,
      d: 12,
      facing: 'south',
      interiorId: 'sports_centre',
      serviceKind: 'amateur_club',
      description: 'Grassroots football clubhouse hosting local tournaments and friendly kickabouts.',
      paletteIndex: 2,
    },

    // ================= DISTRICT E: RECREATION DISTRICT =================
    {
      id: 'bldg-lakeside-cafe',
      name: 'Mirror Lake Pavilion & Outdoor Café',
      shortLabel: 'Lakeside Café',
      district: 'recreation',
      archetype: 'park_pavilion',
      x: 8,
      y: 97,
      w: 18,
      d: 11,
      facing: 'south',
      interiorId: 'cafe_restaurant',
      serviceKind: 'recreation_centre',
      description: 'Relaxed lakeside recreation pavilion, outdoor café terrace, and scenic photo pier.',
      paletteIndex: 1,
    },
    {
      id: 'bldg-recreation-centre',
      name: 'Parkside Recreation Club & Games Lounge',
      shortLabel: 'Games Lounge',
      district: 'recreation',
      archetype: 'park_pavilion',
      x: 96,
      y: 126,
      w: 16,
      d: 12,
      facing: 'north',
      interiorId: 'recreation_lounge',
      serviceKind: 'recreation_centre',
      description: 'Dedicated indoor community games lounge with Snakes & Ladders, Chess boards, and Table Football.',
      paletteIndex: 3,
    },
  ];

  const buildings: WorldBuilding[] = blueprints.map((bp) =>
    finalizeBuilding(bp, theme, clubPrimary, clubAccent)
  );

  // Environmental street furniture, transit stops, trees, fountains, lamps, goals, benches
  const props: WorldProp[] = [
    // Transit Stops (Interactive Fast Travel)
    { id: 'prop-bus-res', kind: 'bus_stop', x: 24, y: 24, district: 'residential', label: `${theme.districtNames.residential} Bus Stop`, interactiveTransport: 'bus' },
    { id: 'prop-taxi-res', kind: 'taxi_stand', x: 54, y: 63, district: 'residential', label: 'Residential Taxi Pickup', interactiveTransport: 'taxi' },
    { id: 'prop-bus-foot', kind: 'bus_stop', x: 148, y: 64, district: 'football', label: 'Stadium Transit Stop', interactiveTransport: 'bus' },
    { id: 'prop-taxi-centre', kind: 'taxi_stand', x: 105, y: 74, district: 'city_centre', label: 'Central Station Taxi Rank', interactiveTransport: 'taxi' },
    { id: 'prop-bus-sports', kind: 'bus_stop', x: 148, y: 111, district: 'local_sports', label: 'Sports Park Bus Stop', interactiveTransport: 'bus' },
    { id: 'prop-bus-rec', kind: 'bus_stop', x: 50.5, y: 110.8, district: 'recreation', label: 'Parkside Bus Stop', interactiveTransport: 'bus' },

    // Synchronized Traffic Lights at all 5 signalized intersections
    ...roadNetwork.trafficLightProps,

    // City Square Fountain & Statues
    { id: 'prop-square-fountain', kind: 'fountain', x: 100, y: 53, district: 'city_centre', label: `${theme.cityName} Civic Fountain`, solidRadius: 2.2 },
    { id: 'prop-stadium-statue', kind: 'statue', x: 158, y: 40, district: 'football', label: `${clubName} Legends Monument`, solidRadius: 1.4 },

    // Café outdoor tables & Street Vendor stalls
    { id: 'prop-cafe-tbl-1', kind: 'cafe_table', x: 48, y: 62, district: 'residential' },
    { id: 'prop-cafe-tbl-2', kind: 'cafe_table', x: 52, y: 62, district: 'residential' },
    { id: 'prop-cafe-tbl-3', kind: 'cafe_table', x: 14, y: 110, district: 'recreation' },
    { id: 'prop-cafe-tbl-4', kind: 'cafe_table', x: 19, y: 110, district: 'recreation' },
    { id: 'prop-stall-1', kind: 'street_stall', x: 91, y: 47, district: 'city_centre', color: '#dc2626', label: 'Matchday Scarf Stall' },
    { id: 'prop-stall-2', kind: 'street_stall', x: 109, y: 47, district: 'city_centre', color: '#0284c7', label: 'Artisan Coffee Cart' },

    // Outdoor sport goals, hoops, floodlights, chess tables, board-game tables & foosball kiosks
    { id: 'prop-goal-1', kind: 'goal_post', x: 150, y: 129, district: 'local_sports' },
    { id: 'prop-goal-2', kind: 'goal_post', x: 168, y: 129, district: 'local_sports' },
    { id: 'prop-goal-3', kind: 'goal_post', x: 173, y: 128, district: 'local_sports' },
    { id: 'prop-goal-4', kind: 'goal_post', x: 186, y: 128, district: 'local_sports' },
    { id: 'prop-goal-res-1', kind: 'goal_post', x: 10, y: 84, district: 'residential' },
    { id: 'prop-goal-res-2', kind: 'goal_post', x: 22, y: 84, district: 'residential' },
    { id: 'prop-hoop-1', kind: 'hoop', x: 199, y: 123, district: 'local_sports' },
    { id: 'prop-hoop-2', kind: 'hoop', x: 87, y: 125, district: 'recreation' },

    // Street Football Court Floodlights (5v5 Turf & 3v3 Concrete Cage)
    { id: 'flood-5v5-1', kind: 'court_floodlight', x: 148.5, y: 121.5, district: 'local_sports' },
    { id: 'flood-5v5-2', kind: 'court_floodlight', x: 169.5, y: 121.5, district: 'local_sports' },
    { id: 'flood-5v5-3', kind: 'court_floodlight', x: 148.5, y: 136.5, district: 'local_sports' },
    { id: 'flood-5v5-4', kind: 'court_floodlight', x: 169.5, y: 136.5, district: 'local_sports' },
    { id: 'flood-cage-1', kind: 'court_floodlight', x: 171.5, y: 121.5, district: 'local_sports' },
    { id: 'flood-cage-2', kind: 'court_floodlight', x: 187.5, y: 134.5, district: 'local_sports' },
    { id: 'flood-res-1', kind: 'court_floodlight', x: 8.5, y: 78.5, district: 'residential' },
    { id: 'flood-res-2', kind: 'court_floodlight', x: 23.5, y: 89.5, district: 'residential' },

    // Park Chess Terrace Tables & Café Chess Table
    { id: 'chess-tbl-1', kind: 'chess_table', x: 13, y: 132, district: 'recreation', label: 'Park Chess Board 1' },
    { id: 'chess-tbl-2', kind: 'chess_table', x: 18.5, y: 132, district: 'recreation', label: 'Park Chess Board 2' },
    { id: 'chess-tbl-3', kind: 'chess_table', x: 15.8, y: 137, district: 'recreation', label: 'Grandmaster Table' },
    { id: 'chess-tbl-cafe', kind: 'chess_table', x: 50, y: 63, district: 'residential', label: 'Café Chess Table' },

    // Snakes & Ladders Pavilion Tables (strictly inside the dedicated park pavilion, well off all roads)
    { id: 'board-tbl-1', kind: 'board_game_table', x: 84, y: 144, district: 'recreation', label: 'Snakes & Ladders Table' },
    { id: 'board-tbl-2', kind: 'board_game_table', x: 90, y: 144, district: 'recreation', label: 'Pavilion Game Table' },
    { id: 'board-tbl-3', kind: 'board_game_table', x: 87, y: 148.5, district: 'recreation', label: 'Garden Terrace Board Table' },

    // Outdoor Foosball / Table Football Kiosks
    { id: 'foosball-arcade', kind: 'foosball_kiosk', x: 94, y: 82, district: 'city_centre', label: 'Arcade Table Football' },
    { id: 'foosball-sports', kind: 'foosball_kiosk', x: 176, y: 109, district: 'local_sports', label: 'Sports Arena Foosball' },

    // Activity Signboards
    { id: 'sign-5v5', kind: 'activity_signboard', x: 159, y: 120.5, district: 'local_sports', label: '5v5 TURF', color: '#10b981' },
    { id: 'sign-3v3', kind: 'activity_signboard', x: 179, y: 120.5, district: 'local_sports', label: '3v3 CAGE', color: '#f59e0b' },
    { id: 'sign-chess', kind: 'activity_signboard', x: 15.5, y: 127, district: 'recreation', label: 'CHESS', color: '#eab308' },
    { id: 'sign-board', kind: 'activity_signboard', x: 87, y: 139, district: 'recreation', label: 'GAMES', color: '#ec4899' },

    // Benches (including street football spectator sidelines, strictly off carriageways)
    { id: 'bench-1', kind: 'bench', x: 14, y: 76.8, district: 'residential' },
    { id: 'bench-2', kind: 'bench', x: 92, y: 58, district: 'city_centre' },
    { id: 'bench-3', kind: 'bench', x: 108, y: 58, district: 'city_centre' },
    { id: 'bench-4', kind: 'bench', x: 20, y: 132, district: 'recreation' },
    { id: 'bench-5', kind: 'bench', x: 72, y: 145, district: 'recreation' },
    { id: 'bench-6', kind: 'bench', x: 156, y: 44, district: 'football' },
    { id: 'bench-5v5-n1', kind: 'bench', x: 154, y: 120.5, district: 'local_sports' },
    { id: 'bench-5v5-n2', kind: 'bench', x: 164, y: 120.5, district: 'local_sports' },
    { id: 'bench-cage-s', kind: 'bench', x: 179, y: 135.5, district: 'local_sports' },

    // Street Lamps along avenues
    { id: 'lamp-1', kind: 'street_lamp', x: 16, y: 24, district: 'residential' },
    { id: 'lamp-2', kind: 'street_lamp', x: 42, y: 24, district: 'residential' },
    { id: 'lamp-3', kind: 'street_lamp', x: 76, y: 24, district: 'city_centre' },
    { id: 'lamp-4', kind: 'street_lamp', x: 114, y: 24, district: 'city_centre' },
    { id: 'lamp-5', kind: 'street_lamp', x: 154, y: 24, district: 'football' },
    { id: 'lamp-6', kind: 'street_lamp', x: 186, y: 24, district: 'football' },
    { id: 'lamp-7', kind: 'street_lamp', x: 22, y: 64, district: 'residential' },
    { id: 'lamp-8', kind: 'street_lamp', x: 82, y: 64, district: 'city_centre' },
    { id: 'lamp-9', kind: 'street_lamp', x: 122, y: 64, district: 'city_centre' },
    { id: 'lamp-10', kind: 'street_lamp', x: 166, y: 64, district: 'football' },
    { id: 'lamp-11', kind: 'street_lamp', x: 34, y: 111, district: 'recreation' },
    { id: 'lamp-12', kind: 'street_lamp', x: 88, y: 111, district: 'city_centre' },
    { id: 'lamp-13', kind: 'street_lamp', x: 164, y: 111, district: 'local_sports' },

    // Parked vehicles aligned cleanly inside marked parking bays (solid OBB collision, clear of roads/crossings)
    // Football District: Club Team Coach + luxury player/VIP vehicles + supporter cars
    { id: 'car-park-club-bus', kind: 'parked_car', vehicleKind: 'club_bus', x: 159.1, y: 58.4, axis: 'x', direction: 1, district: 'football', color: clubPrimary, secondaryColor: '#0f172a', liveryAccent: clubAccent, label: `${clubName} Team Coach` },
    { id: 'car-park-foot-1', kind: 'parked_car', vehicleKind: 'supercar', x: 152.2, y: 53.4, axis: 'x', direction: 1, district: 'football', color: '#dc2626', secondaryColor: '#111827' },
    { id: 'car-park-foot-2', kind: 'parked_car', vehicleKind: 'luxury_suv', x: 157.8, y: 53.4, axis: 'x', direction: 1, district: 'football', color: '#1e293b', secondaryColor: '#0f172a' },
    { id: 'car-park-foot-3', kind: 'parked_car', vehicleKind: 'sports', x: 163.4, y: 53.4, axis: 'x', direction: -1, district: 'football', color: '#0284c7', secondaryColor: '#0f172a', isDisabledBay: true },
    { id: 'car-park-foot-4', kind: 'parked_car', vehicleKind: 'executive', x: 152.2, y: 58.4, axis: 'x', direction: 1, district: 'football', color: '#cbd5e1', secondaryColor: '#334155', isDisabledBay: true },
    { id: 'car-park-foot-5', kind: 'parked_car', vehicleKind: 'van', x: 170.0, y: 63.2, axis: 'x', direction: -1, district: 'football', color: '#f1f5f9', liveryAccent: clubPrimary },
    // Residential District: family cars, compact cars, hatchbacks, electric saloon (safely off carriageway)
    { id: 'car-park-res-1', kind: 'parked_car', vehicleKind: 'hatchback', x: 10.0, y: 23.9, axis: 'x', direction: 1, district: 'residential', color: '#3b5b7c' },
    { id: 'car-park-res-2', kind: 'parked_car', vehicleKind: 'compact', x: 35.6, y: 23.9, axis: 'x', direction: -1, district: 'residential', color: '#b45309' },
    { id: 'car-park-res-3', kind: 'parked_car', vehicleKind: 'sedan', x: 46.1, y: 23.9, axis: 'x', direction: 1, district: 'residential', color: '#64748b' },
    { id: 'car-park-res-4', kind: 'parked_car', vehicleKind: 'suv', x: 10.1, y: 63.35, axis: 'x', direction: 1, district: 'residential', color: '#1e3a5f' },
    { id: 'car-park-res-5', kind: 'parked_car', vehicleKind: 'electric', x: 34.3, y: 63.35, axis: 'x', direction: -1, district: 'residential', color: '#e2e8f0', isDisabledBay: true },
    // City Centre: Luxury hotel & showroom prestige cars + city taxis
    { id: 'car-park-cen-1', kind: 'parked_car', vehicleKind: 'supercar', x: 70.1, y: 63.15, axis: 'x', direction: 1, district: 'city_centre', color: '#eab308', secondaryColor: '#0f172a' },
    { id: 'car-park-cen-2', kind: 'parked_car', vehicleKind: 'executive', x: 129.1, y: 63.15, axis: 'x', direction: -1, district: 'city_centre', color: '#111827', secondaryColor: '#1e293b', isDisabledBay: true },
    { id: 'car-park-cen-3', kind: 'parked_car', vehicleKind: 'taxi', x: 84.1, y: 74.35, axis: 'x', direction: 1, district: 'city_centre', color: theme.taxiColor },
    { id: 'car-park-cen-4', kind: 'parked_car', vehicleKind: 'luxury_suv', x: 118.1, y: 74.35, axis: 'x', direction: -1, district: 'city_centre', color: '#334155' },
    // Local Sports & Recreation: family hatchbacks & SUVs
    { id: 'car-park-sp-1', kind: 'parked_car', vehicleKind: 'suv', x: 168.5, y: 110.7, axis: 'x', direction: 1, district: 'local_sports', color: '#2b5b44' },
    { id: 'car-park-sp-2', kind: 'parked_car', vehicleKind: 'compact', x: 198.1, y: 110.7, axis: 'x', direction: -1, district: 'local_sports', color: '#991b1b', isDisabledBay: true },
    { id: 'car-park-rec-1', kind: 'parked_car', vehicleKind: 'hatchback', x: 40.1, y: 110.7, axis: 'x', direction: 1, district: 'recreation', color: '#475569' },

    // Football District Club Banners & Flagpoles (Club Identity & Matchday Atmosphere)
    { id: 'banner-foot-1', kind: 'club_banner', x: 152, y: 34, district: 'football', color: clubPrimary, liveryAccent: clubAccent },
    { id: 'banner-foot-2', kind: 'club_banner', x: 164, y: 34, district: 'football', color: clubPrimary, liveryAccent: clubAccent },
    { id: 'banner-foot-3', kind: 'club_banner', x: 152, y: 45, district: 'football', color: clubPrimary, liveryAccent: clubAccent },
    { id: 'banner-foot-4', kind: 'club_banner', x: 164, y: 45, district: 'football', color: clubPrimary, liveryAccent: clubAccent },
    { id: 'banner-foot-5', kind: 'club_banner', x: 180, y: 24, district: 'football', color: clubPrimary, liveryAccent: clubAccent },
    { id: 'banner-foot-6', kind: 'club_banner', x: 196, y: 24, district: 'football', color: clubPrimary, liveryAccent: clubAccent },

    // Civic Plaza & Stadium Forecourt Bollards + Country-Consistent Road Signs
    { id: 'bollard-1', kind: 'bollard', x: 94, y: 63, district: 'city_centre', solidRadius: 0.45 },
    { id: 'bollard-2', kind: 'bollard', x: 97, y: 63, district: 'city_centre', solidRadius: 0.45 },
    { id: 'bollard-3', kind: 'bollard', x: 103, y: 63, district: 'city_centre', solidRadius: 0.45 },
    { id: 'bollard-4', kind: 'bollard', x: 106, y: 63, district: 'city_centre', solidRadius: 0.45 },
    { id: 'bollard-5', kind: 'bollard', x: 155, y: 48, district: 'football', solidRadius: 0.45 },
    { id: 'bollard-6', kind: 'bollard', x: 161, y: 48, district: 'football', solidRadius: 0.45 },

    ...roadNetwork.roadSignProps,

    { id: 'planter-1', kind: 'flower_planter', x: 20, y: 23.5, district: 'residential', color: '#e11d48' },
    { id: 'planter-2', kind: 'flower_planter', x: 38, y: 23.5, district: 'residential', color: '#f59e0b' },
    { id: 'planter-3', kind: 'flower_planter', x: 93, y: 50, district: 'city_centre', color: '#ec4899' },
    { id: 'planter-4', kind: 'flower_planter', x: 107, y: 50, district: 'city_centre', color: '#f59e0b' },
    { id: 'planter-5', kind: 'flower_planter', x: 93, y: 56, district: 'city_centre', color: '#3b82f6' },
    { id: 'planter-6', kind: 'flower_planter', x: 107, y: 56, district: 'city_centre', color: '#e11d48' },
    { id: 'planter-7', kind: 'flower_planter', x: 153, y: 40, district: 'football', color: clubPrimary },
    { id: 'planter-8', kind: 'flower_planter', x: 163, y: 40, district: 'football', color: clubPrimary },
    { id: 'planter-9', kind: 'flower_planter', x: 24, y: 110, district: 'recreation', color: '#a855f7' },
    { id: 'planter-10', kind: 'flower_planter', x: 68, y: 140, district: 'recreation', color: '#f43f5e' },

    // Subtle street drain grates along curbs
    { id: 'drain-1', kind: 'drain_grate', x: 28, y: 25.5, district: 'residential' },
    { id: 'drain-2', kind: 'drain_grate', x: 84, y: 65.8, district: 'city_centre' },
    { id: 'drain-3', kind: 'drain_grate', x: 118, y: 65.8, district: 'city_centre' },
    { id: 'drain-4', kind: 'drain_grate', x: 158, y: 65.8, district: 'football' },
    { id: 'drain-5', kind: 'drain_grate', x: 46, y: 112.8, district: 'recreation' },

    // Clipped hedges & ornamental bushes around parks & residential blocks
    { id: 'hedge-1', kind: 'bush_hedge', x: 10, y: 76, district: 'residential' },
    { id: 'hedge-2', kind: 'bush_hedge', x: 19, y: 76, district: 'residential' },
    { id: 'hedge-3', kind: 'bush_hedge', x: 26, y: 128, district: 'recreation' },
    { id: 'hedge-4', kind: 'bush_hedge', x: 68, y: 132, district: 'recreation' },
    { id: 'hedge-5', kind: 'bush_hedge', x: 92, y: 142, district: 'recreation' },
    { id: 'hedge-6', kind: 'bush_hedge', x: 147, y: 43, district: 'football' },
    { id: 'hedge-7', kind: 'bush_hedge', x: 204, y: 120, district: 'local_sports' },
  ];

  // Varied botanical trees tailored to each district & country climate (never identical clones!)
  const secondaryTreeKind: WorldProp['kind'] =
    theme.treeKind === 'tree_palm'
      ? 'tree_cypress'
      : theme.treeKind === 'tree_cypress'
        ? 'tree_oak'
        : 'tree_birch';
  const tertiaryTreeKind: WorldProp['kind'] =
    theme.treeKind === 'tree_oak' ? 'tree_cypress' : 'tree_oak';

  const treeCoords: Array<{
    x: number;
    y: number;
    district: OpenWorldDistrictId;
    kindOverride?: WorldProp['kind'];
    scale?: number;
  }> = [
    { x: 9, y: 79, district: 'residential', scale: 1.08 },
    { x: 22, y: 80, district: 'residential', kindOverride: secondaryTreeKind, scale: 0.94 },
    { x: 12, y: 88, district: 'residential', scale: 1.15 },
    { x: 25, y: 12, district: 'residential', kindOverride: secondaryTreeKind, scale: 0.88 },
    { x: 53, y: 16, district: 'residential', scale: 1.02 },
    { x: 88, y: 46, district: 'city_centre', kindOverride: 'tree_birch', scale: 0.92 },
    { x: 112, y: 46, district: 'city_centre', kindOverride: 'tree_birch', scale: 0.95 },
    { x: 88, y: 60, district: 'city_centre', kindOverride: secondaryTreeKind, scale: 0.9 },
    { x: 112, y: 60, district: 'city_centre', kindOverride: secondaryTreeKind, scale: 0.94 },
    { x: 148, y: 36, district: 'football', kindOverride: tertiaryTreeKind, scale: 1.04 },
    { x: 165, y: 36, district: 'football', kindOverride: tertiaryTreeKind, scale: 1.0 },
    { x: 210, y: 34, district: 'football', scale: 1.12 },
    { x: 14, y: 126, district: 'recreation', scale: 1.18 },
    { x: 16, y: 146, district: 'recreation', kindOverride: secondaryTreeKind, scale: 1.05 },
    { x: 22, y: 156, district: 'recreation', scale: 1.14 },
    { x: 48, y: 155, district: 'recreation', kindOverride: tertiaryTreeKind, scale: 1.08 },
    { x: 52, y: 128, district: 'recreation', kindOverride: 'tree_birch', scale: 0.96 },
    { x: 74, y: 132, district: 'recreation', scale: 1.12 },
    { x: 76, y: 150, district: 'recreation', kindOverride: secondaryTreeKind, scale: 1.0 },
    { x: 98, y: 148, district: 'recreation', kindOverride: tertiaryTreeKind, scale: 1.16 },
    { x: 110, y: 144, district: 'recreation', scale: 1.06 },
    { x: 148, y: 158, district: 'local_sports', scale: 1.05 },
    { x: 188, y: 156, district: 'local_sports', kindOverride: secondaryTreeKind, scale: 0.96 },
    { x: 208, y: 134, district: 'local_sports', scale: 1.1 },
  ];

  treeCoords.forEach((tc, idx) => {
    props.push({
      id: `tree-${idx}`,
      kind: tc.kindOverride ?? theme.treeKind,
      x: tc.x,
      y: tc.y,
      district: tc.district,
      scale: tc.scale ?? 1.0,
      solidRadius: 0.9,
    });
  });

  return {
    theme,
    trafficRules: roadNetwork.trafficRules,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    districts,
    roads,
    intersections: roadNetwork.intersections,
    crossings: roadNetwork.crossings,
    parkingBays: roadNetwork.parkingBays,
    zones,
    buildings,
    props,
    trafficLanes: roadNetwork.initialVehicles,
  };
}

/**
 * Builds connected, walkable 2.5D isometric interior scenes so entering major buildings
 * (Apartment, Shopping Mall, Stadium, Training Complex, Car Showroom, Property Agency,
 * Agent Office, Media Centre, Cafés, etc.) feels genuinely inhabited and interactive.
 */
export function buildInteriorScene(
  interiorId: OpenWorldInteriorId,
  params: {
    cityName: string;
    clubName: string;
    clubPrimary: string;
    clubAccent: string;
    ownedLifestyleIds: string[];
    hasHomeSecurity: boolean;
    residenceTitle?: string;
    lifeSim?: OpenWorldLifeSimState;
  }
): InteriorSceneSpec {
  const owns = (id: string) => params.ownedLifestyleIds.includes(id);

  switch (interiorId) {
    case 'apartment': {
      const hasDesignerFurn = owns('lux-interior-furniture');
      const hasOled = owns('tech-oled-tv') || owns('tech-gaming-console');
      const hasRecoverySuite = owns('lux-recovery-suite');
      const lifeSim = params.lifeSim;
      const livingWithParents = lifeSim ? lifeSim.household.livingWithParents : true;
      const minuteOfDay = lifeSim ? lifeSim.clock.minuteOfDay : 8 * 60 + 30;

      // Place Mother & Father dynamically according to their real daily schedule
      const parentNpcs: InteriorSceneSpec['npcs'] = [];
      if (livingWithParents && lifeSim) {
        for (const parent of lifeSim.household.parents) {
          const slot = resolveParentScheduleSlot(parent, minuteOfDay);
          if (slot.isAtHome) {
            parentNpcs.push({
              id: parent.id,
              name: parent.name,
              roleLabel: `${parent.role === 'mother' ? 'Mother' : 'Father'} · ${slot.activityLabel}`,
              x: slot.homeX,
              y: slot.homeY,
              skinTone: parent.skinTone,
              hairColor: parent.hairColor,
              shirtColor: parent.shirtColor,
              trouserColor: parent.trouserColor,
              greeting: slot.greeting,
              actionId: `family_parent:${parent.id}`,
            });
          }
        }
      }

      const props: InteriorSceneSpec['props'] = [
        // --- PLAYER BEDROOM (Top-Left Zone) ---
        {
          id: 'int-bed',
          kind: 'bed',
          x: 2.0,
          y: 2.0,
          w: 4.4,
          d: 3.6,
          h: 1.2,
          color: '#1e3a5f',
          accentColor: params.clubPrimary || '#3b82f6',
          label: 'Your Bed · Sleep & Rest (1h–10h)',
          actionId: 'home_bed',
          solid: true,
        },
        {
          id: 'int-wardrobe',
          kind: 'wardrobe',
          x: 7.0,
          y: 1.9,
          w: 2.4,
          d: 1.5,
          h: 2.6,
          color: '#6b4c35',
          accentColor: '#d4a373',
          label: 'Wardrobe · Change Outfit',
          actionId: 'home_wardrobe',
          solid: true,
        },
        {
          id: 'int-computer',
          kind: 'desk',
          x: 2.0,
          y: 6.8,
          w: 3.4,
          d: 1.8,
          h: 1.4,
          color: '#334155',
          accentColor: '#38bdf8',
          label: 'Desk & PC · News & Tactics',
          actionId: 'home_computer',
          solid: true,
        },

        // --- LIVING ROOM (Center Zone) ---
        {
          id: 'int-tv',
          kind: 'tv_console',
          x: 10.6,
          y: 6.2,
          w: 4.4,
          d: 1.4,
          h: 2.2,
          color: '#111827',
          accentColor: hasOled ? '#38bdf8' : '#64748b',
          label: hasOled ? 'OLED Smart TV · Highlights & Shows' : 'Living Room TV · Watch Football',
          actionId: 'home_tv',
          solid: true,
        },
        {
          id: 'int-console',
          kind: 'gaming_console',
          x: 15.2,
          y: 6.3,
          w: 1.5,
          d: 1.2,
          h: 1.1,
          color: '#0f172a',
          accentColor: '#38bdf8',
          label: 'Gaming Console · Play Games',
          actionId: 'home_console',
          solid: true,
        },
        {
          id: 'int-sofa',
          kind: 'sofa',
          x: 10.2,
          y: 10.0,
          w: 5.2,
          d: 2.2,
          h: 1.3,
          color: hasDesignerFurn ? '#7c2d12' : '#334155',
          accentColor: '#cbd5e1',
          label: 'Living Room Sofa · Relax & Watch TV',
          actionId: 'home_sofa',
          solid: true,
        },

        // --- KITCHEN & DINING (Right Zone) ---
        {
          id: 'int-fridge',
          kind: 'fridge',
          x: 24.4,
          y: 9.2,
          w: 2.0,
          d: 1.8,
          h: 2.7,
          color: '#cbd5e1',
          accentColor: '#94a3b8',
          label: 'Fridge · Snack & Simple Meal',
          actionId: 'home_fridge',
          solid: true,
        },
        {
          id: 'int-cooker',
          kind: 'cooker',
          x: 21.4,
          y: 9.2,
          w: 2.4,
          d: 1.8,
          h: 1.6,
          color: '#475569',
          accentColor: '#f97316',
          label: 'Cooker & Stove · Cook Footballer Meals',
          actionId: 'home_cooker',
          solid: true,
        },
        {
          id: 'int-dining',
          kind: 'dining_table',
          x: 20.6,
          y: 14.4,
          w: 4.4,
          d: 2.8,
          h: 1.2,
          color: '#78350f',
          accentColor: '#e2e8f0',
          label: 'Family Dining Table · Eat & Gather',
          actionId: 'home_fridge',
          solid: true,
        },

        // --- BATHROOM (Bottom-Left Zone) ---
        {
          id: 'int-shower',
          kind: 'shower',
          x: 2.0,
          y: 13.0,
          w: 2.8,
          d: 2.8,
          h: 2.6,
          color: '#bae6fd',
          accentColor: '#0284c7',
          label: 'Shower · Freshen Up (Hygiene)',
          actionId: 'home_shower',
          solid: true,
        },
        {
          id: 'int-mirror',
          kind: 'mirror',
          x: 5.4,
          y: 13.0,
          w: 1.8,
          d: 1.2,
          h: 2.3,
          color: '#e0f2fe',
          accentColor: '#94a3b8',
          label: 'Bathroom Mirror · Appearance & Pep Talk',
          actionId: 'home_mirror',
          solid: true,
        },

        // --- RECOVERY & HOME SECURITY ---
        {
          id: 'int-recovery',
          kind: 'recovery_pod',
          x: 11.4,
          y: 1.9,
          w: 3.8,
          d: 2.8,
          h: 1.4,
          color: hasRecoverySuite ? '#0284c7' : '#475569',
          accentColor: '#bae6fd',
          label: hasRecoverySuite ? 'Home Cryo & Hydro Suite' : 'Stretch & Recovery Mat',
          actionId: 'apartment_recovery',
          solid: true,
        },
        {
          id: 'int-security',
          kind: 'security_panel',
          x: 16.4,
          y: 16.4,
          w: 2.2,
          d: 1.4,
          h: 2.0,
          color: params.hasHomeSecurity ? '#059669' : '#475569',
          accentColor: '#fef08a',
          label: 'Home Security & Access Panel',
          actionId: 'manage_security',
          solid: true,
        },
        {
          id: 'int-plant-1',
          kind: 'potted_plant',
          x: 7.4,
          y: 16.6,
          w: 1.5,
          d: 1.5,
          h: 2.0,
          color: '#15803d',
          accentColor: '#92400e',
          solid: true,
        },
        {
          id: 'int-exit',
          kind: 'exit_mat',
          x: 12.2,
          y: 19.6,
          w: 3.4,
          d: 1.6,
          h: 0.1,
          color: '#0ea5e9',
          label: 'Exit to Street',
          solid: false,
        },
      ];

      // Add Parents' Bedroom furnishings when living in the Starting Family Home
      if (livingWithParents) {
        props.push({
          id: 'int-parents-bed',
          kind: 'bed',
          x: 20.6,
          y: 2.0,
          w: 4.8,
          d: 3.8,
          h: 1.2,
          color: '#374151',
          accentColor: '#0f766e',
          label: 'Parents’ Bedroom',
          solid: true,
        });
      }

      const houseTitle = livingWithParents
        ? `${params.cityName} Family Home`
        : params.residenceTitle ?? `${params.cityName} Player Residence`;
      const houseSubtitle = livingWithParents
        ? 'Your Family Home · Bedroom, Living Room, Kitchen, Bathroom & Parents'
        : 'Personal Residence · Bedroom, Lounge, Kitchen, Bathroom & Recovery';

      return {
        id: 'apartment',
        title: houseTitle,
        subtitle: houseSubtitle,
        width: 28,
        depth: 22,
        floorColorA: hasDesignerFurn ? '#8f6b47' : '#7c6248',
        floorColorB: hasDesignerFurn ? '#82603f' : '#705840',
        wallColorLeft: '#e2dcd2',
        wallColorRight: '#cfc8bc',
        trimColor: '#4b5563',
        spawnX: 13.8,
        spawnY: 17.6,
        exitX: 13.8,
        exitY: 20.4,
        props,
        npcs: parentNpcs,
      };
    }

    case 'shopping_mall':
      return {
        id: 'shopping_mall',
        title: `${params.cityName} Grand Mall Atrium`,
        subtitle: 'Tech, Boots, Fashion, Jewellery, Furniture & Food Court',
        width: 28,
        depth: 20,
        floorColorA: '#d6d2c8',
        floorColorB: '#c8c3b8',
        wallColorLeft: '#e8e4db',
        wallColorRight: '#d8d3c7',
        trimColor: '#b45309',
        spawnX: 14,
        spawnY: 16.2,
        exitX: 14,
        exitY: 18.4,
        props: [
          { id: 'mall-tech', kind: 'counter', x: 3, y: 3, w: 6, d: 2.4, h: 1.8, color: '#1e3a5f', accentColor: '#38bdf8', label: 'Electronics & Phones', actionId: 'shop_technology', solid: true },
          { id: 'mall-luxury', kind: 'display_rack', x: 11, y: 3, w: 6, d: 2.4, h: 2.0, color: '#78350f', accentColor: '#fbbf24', label: 'Fashion, Watches & Decor', actionId: 'shop_luxury', solid: true },
          { id: 'mall-boots', kind: 'display_rack', x: 19, y: 3, w: 6, d: 2.4, h: 1.9, color: '#065f46', accentColor: '#34d399', label: 'Sportswear & Football Boots', actionId: 'shop_boots', solid: true },
          { id: 'mall-food', kind: 'dining_table', x: 4, y: 10.5, w: 5.2, d: 3.2, h: 1.3, color: '#991b1b', accentColor: '#fde68a', label: 'Food Court & Coffee', actionId: 'mall_dining', solid: true },
          { id: 'mall-photo', kind: 'press_backdrop', x: 19, y: 10.5, w: 5.2, d: 2.4, h: 2.6, color: '#312e81', accentColor: '#c084fc', label: 'Portrait & Brand Studio', actionId: 'photo_shoot', solid: true },
          { id: 'int-exit', kind: 'exit_mat', x: 12.5, y: 17.8, w: 3.0, d: 1.6, h: 0.1, color: '#0ea5e9', label: 'Exit to City Centre', solid: false },
        ],
        npcs: [
          { id: 'mall-clerk-1', name: 'Elena', roleLabel: 'Tech Specialist', x: 5.5, y: 6.2, skinTone: '#e8be96', hairColor: '#2c1e16', shirtColor: '#0284c7', trouserColor: '#1e293b', greeting: 'Welcome! Looking for the latest console, OLED screen, or Titanium Pro smartphone?', actionId: 'shop_technology' },
          { id: 'mall-clerk-2', name: 'Marco', roleLabel: 'Style Advisor', x: 14, y: 6.2, skinTone: '#d4a373', hairColor: '#1a1a1a', shirtColor: '#78350f', trouserColor: '#111827', greeting: 'Custom matchday suits, Swiss watches, and designer interiors ready for delivery.', actionId: 'shop_luxury' },
        ],
      };

    case 'stadium':
      return {
        id: 'stadium',
        title: `${params.clubName} Stadium Concourse`,
        subtitle: 'Players Tunnel, Supporters Gallery & Matchday Entrance',
        width: 28,
        depth: 20,
        floorColorA: '#3b4858',
        floorColorB: '#323e4d',
        wallColorLeft: params.clubPrimary,
        wallColorRight: '#1e293b',
        trimColor: params.clubAccent,
        spawnX: 14,
        spawnY: 16.2,
        exitX: 14,
        exitY: 18.4,
        props: [
          { id: 'stad-tunnel', kind: 'pitch_view_window', x: 9.5, y: 2.0, w: 9.0, d: 2.2, h: 3.2, color: '#15803d', accentColor: params.clubAccent, label: 'Players Tunnel · Matchday Kickoff', actionId: 'stadium_matchday', solid: true },
          { id: 'stad-trophies', kind: 'trophy_case', x: 2.5, y: 3.0, w: 5.0, d: 2.2, h: 2.5, color: '#1e293b', accentColor: '#facc15', label: 'Club Honours & History', actionId: 'stadium_tour', solid: true },
          { id: 'stad-merch', kind: 'counter', x: 20.5, y: 3.0, w: 5.2, d: 2.4, h: 1.7, color: params.clubPrimary, accentColor: '#ffffff', label: 'Supporters Signing Desk', actionId: 'stadium_fans', solid: true },
          { id: 'int-exit', kind: 'exit_mat', x: 12.5, y: 17.8, w: 3.0, d: 1.6, h: 0.1, color: '#0ea5e9', label: 'Exit to Stadium Plaza', solid: false },
        ],
        npcs: [
          { id: 'stad-steward', name: 'Graham', roleLabel: 'Stadium Director', x: 14, y: 6.2, skinTone: '#e8be96', hairColor: '#94a3b8', shirtColor: params.clubPrimary, trouserColor: '#0f172a', greeting: 'The pitch is immaculate today. Supporters are waiting outside for signed shirts!', actionId: 'stadium_fans' },
        ],
      };

    case 'training_complex':
      return {
        id: 'training_complex',
        title: `${params.clubName} Performance & Recovery Hub`,
        subtitle: 'Pitch Training, Physio Recovery, Ice Baths & Tactical Desk',
        width: 26,
        depth: 19,
        floorColorA: '#475569',
        floorColorB: '#3f4c5e',
        wallColorLeft: '#e2e8f0',
        wallColorRight: '#cbd5e1',
        trimColor: params.clubPrimary,
        spawnX: 13,
        spawnY: 15.2,
        exitX: 13,
        exitY: 17.4,
        props: [
          { id: 'tr-pitch-door', kind: 'pitch_view_window', x: 9.0, y: 2.0, w: 8.0, d: 2.0, h: 3.0, color: '#16a34a', accentColor: '#ffffff', label: 'Training Ground Pitch Drills', actionId: 'launch_training', solid: true },
          { id: 'tr-physio', kind: 'physio_table', x: 2.5, y: 4.0, w: 4.6, d: 2.4, h: 1.4, color: '#0284c7', accentColor: '#e0f2fe', label: 'Physio & Sports Massage', actionId: 'club_physio', solid: true },
          { id: 'tr-cryo', kind: 'recovery_pod', x: 2.5, y: 9.5, w: 4.4, d: 2.8, h: 1.6, color: '#0369a1', accentColor: '#7dd3fc', label: 'Cryo & Ice Bath Suite', actionId: 'club_ice_bath', solid: true },
          { id: 'tr-gym', kind: 'gym_rack', x: 19.0, y: 4.0, w: 4.8, d: 3.2, h: 2.4, color: '#1e293b', accentColor: params.clubAccent, label: 'Pro Gym & Mobility Area', actionId: 'club_mobility', solid: true },
          { id: 'int-exit', kind: 'exit_mat', x: 11.5, y: 16.8, w: 3.0, d: 1.6, h: 0.1, color: '#0ea5e9', label: 'Exit to Football District', solid: false },
        ],
        npcs: [
          { id: 'tr-coach', name: 'Head Coach', roleLabel: 'First-Team Manager', x: 13, y: 6.4, skinTone: '#e8be96', hairColor: '#475569', shirtColor: params.clubPrimary, trouserColor: '#0f172a', greeting: 'Good to see you on time. Ready to sharpen up on the grass or recover with the physios?', actionId: 'talk_manager' },
          { id: 'tr-physio-npc', name: 'Dr. Clara', roleLabel: 'Head Physio', x: 7.8, y: 7.4, skinTone: '#d4a373', hairColor: '#3b2416', shirtColor: '#0ea5e9', trouserColor: '#1e293b', greeting: 'Keep an eye on your recovery load between fixtures — ice bath and massage are ready.', actionId: 'club_physio' },
        ],
      };

    case 'car_showroom':
      return {
        id: 'car_showroom',
        title: 'Apex Motors Luxury Showroom',
        subtitle: 'Vehicles Connected Directly to Your Lifestyle Garage & Travel',
        width: 26,
        depth: 19,
        floorColorA: '#cfd6df',
        floorColorB: '#bfc8d4',
        wallColorLeft: '#1e293b',
        wallColorRight: '#334155',
        trimColor: '#dc2626',
        spawnX: 13,
        spawnY: 15.2,
        exitX: 13,
        exitY: 17.4,
        props: [
          { id: 'car-disp-1', kind: 'car_display', x: 3.0, y: 3.5, w: 5.5, d: 3.0, h: 1.6, color: '#dc2626', accentColor: '#f8fafc', label: 'Sports Coupe & Supercar Bay', actionId: 'shop_vehicles', solid: true },
          { id: 'car-disp-2', kind: 'car_display', x: 17.0, y: 3.5, w: 5.5, d: 3.0, h: 1.7, color: '#1e3a5f', accentColor: '#e2e8f0', label: 'Daily Drivers & Luxury SUVs', actionId: 'shop_vehicles', solid: true },
          { id: 'car-desk', kind: 'desk', x: 10.5, y: 8.5, w: 5.0, d: 2.4, h: 1.4, color: '#0f172a', accentColor: '#dc2626', label: 'Vehicle Sales & Keys Desk', actionId: 'shop_vehicles', solid: true },
          { id: 'int-exit', kind: 'exit_mat', x: 11.5, y: 16.8, w: 3.0, d: 1.6, h: 0.1, color: '#0ea5e9', label: 'Exit to City Centre', solid: false },
        ],
        npcs: [
          { id: 'car-dealer', name: 'Henrik', roleLabel: 'Showroom Director', x: 13, y: 6.8, skinTone: '#e8be96', hairColor: '#2c1e16', shirtColor: '#111827', trouserColor: '#1e293b', greeting: 'Every car on this floor can be driven around the city today. Care to inspect our lineup?', actionId: 'shop_vehicles' },
        ],
      };

    case 'property_agency':
      return {
        id: 'property_agency',
        title: 'Sovereign Estates Property Agency',
        subtitle: 'Buy Apartments, Villas, Estates & Manage Rental Portfolio',
        width: 24,
        depth: 18,
        floorColorA: '#e0d8cb',
        floorColorB: '#d3cab9',
        wallColorLeft: '#f3efe6',
        wallColorRight: '#e3dcd0',
        trimColor: '#b45309',
        spawnX: 12,
        spawnY: 14.2,
        exitX: 12,
        exitY: 16.4,
        props: [
          { id: 'prop-desk', kind: 'desk', x: 9.0, y: 4.5, w: 6.0, d: 2.4, h: 1.4, color: '#78350f', accentColor: '#fbbf24', label: 'Real Estate Portfolio Desk', actionId: 'shop_properties', solid: true },
          { id: 'prop-sec-desk', kind: 'security_panel', x: 17.5, y: 4.5, w: 3.6, d: 2.2, h: 1.8, color: '#0f766e', accentColor: '#99f6e4', label: 'Gated Access & Security Estates', actionId: 'manage_security', solid: true },
          { id: 'int-exit', kind: 'exit_mat', x: 10.5, y: 15.8, w: 3.0, d: 1.6, h: 0.1, color: '#0ea5e9', label: 'Exit to Street', solid: false },
        ],
        npcs: [
          { id: 'prop-agent', name: 'Victoria', roleLabel: 'Senior Property Broker', x: 12, y: 8.0, skinTone: '#f1d0b5', hairColor: '#7c4a21', shirtColor: '#1e3a5f', trouserColor: '#0f172a', greeting: 'Looking to upgrade your residence or build weekly rental income across the city?', actionId: 'shop_properties' },
        ],
      };

    case 'agent_office':
      return {
        id: 'agent_office',
        title: 'ProLine Player Agent & Club Negotiations',
        subtitle: 'Contracts, Renewals, Transfer Strategy & Career Representation',
        width: 24,
        depth: 18,
        floorColorA: '#374151',
        floorColorB: '#2f3846',
        wallColorLeft: '#1e293b',
        wallColorRight: '#273549',
        trimColor: '#38bdf8',
        spawnX: 12,
        spawnY: 14.2,
        exitX: 12,
        exitY: 16.4,
        props: [
          { id: 'agent-desk', kind: 'desk', x: 8.8, y: 4.2, w: 6.4, d: 2.5, h: 1.4, color: '#0f172a', accentColor: '#38bdf8', label: 'Agent Contract & Transfer Desk', actionId: 'agent_contracts', solid: true },
          { id: 'agent-sec', kind: 'security_panel', x: 17.5, y: 5.0, w: 3.4, d: 2.0, h: 1.8, color: '#0f172a', accentColor: '#f59e0b', label: 'Personal Security Advisory', actionId: 'manage_security', solid: true },
          { id: 'int-exit', kind: 'exit_mat', x: 10.5, y: 15.8, w: 3.0, d: 1.6, h: 0.1, color: '#0ea5e9', label: 'Exit to Street', solid: false },
        ],
        npcs: [
          { id: 'agent-npc', name: 'Your Agent', roleLabel: 'Football Representative', x: 12, y: 7.8, skinTone: '#d4a373', hairColor: '#1f2937', shirtColor: '#1d4ed8', trouserColor: '#0f172a', greeting: 'Let us review your current contract, renewal options, and interest from rival clubs.', actionId: 'agent_contracts' },
        ],
      };

    case 'sponsorship_hq':
      return {
        id: 'sponsorship_hq',
        title: 'Vanguard Brand & Sponsorship HQ',
        subtitle: 'Commercial Endorsements, Photo Campaigns & Global Deals',
        width: 24,
        depth: 18,
        floorColorA: '#e5e7eb',
        floorColorB: '#d5dae1',
        wallColorLeft: '#1e1b4b',
        wallColorRight: '#312e81',
        trimColor: '#f59e0b',
        spawnX: 12,
        spawnY: 14.2,
        exitX: 12,
        exitY: 16.4,
        props: [
          { id: 'spon-desk', kind: 'desk', x: 8.5, y: 4.2, w: 6.6, d: 2.4, h: 1.4, color: '#312e81', accentColor: '#facc15', label: 'Endorsement Contracts Desk', actionId: 'sponsorship_deals', solid: true },
          { id: 'spon-backdrop', kind: 'press_backdrop', x: 17.2, y: 3.4, w: 4.4, d: 2.2, h: 2.8, color: '#0f172a', accentColor: '#38bdf8', label: 'Brand Campaign Photo Studio', actionId: 'photo_shoot', solid: true },
          { id: 'int-exit', kind: 'exit_mat', x: 10.5, y: 15.8, w: 3.0, d: 1.6, h: 0.1, color: '#0ea5e9', label: 'Exit to City Centre', solid: false },
        ],
        npcs: [
          { id: 'spon-exec', name: 'Sonia', roleLabel: 'Commercial Director', x: 12, y: 7.8, skinTone: '#8d5524', hairColor: '#1a1a1a', shirtColor: '#f59e0b', trouserColor: '#111827', greeting: 'Your commercial profile is turning heads. Ready to review active sponsorship offers?', actionId: 'sponsorship_deals' },
        ],
      };

    case 'media_centre':
      return {
        id: 'media_centre',
        title: 'Broadcast Media & Interview Centre',
        subtitle: 'Press Conferences, Live Interviews & Media Relations',
        width: 24,
        depth: 18,
        floorColorA: '#2c3645',
        floorColorB: '#232c38',
        wallColorLeft: '#0f172a',
        wallColorRight: '#1e293b',
        trimColor: '#38bdf8',
        spawnX: 12,
        spawnY: 14.2,
        exitX: 12,
        exitY: 16.4,
        props: [
          { id: 'media-stage', kind: 'press_backdrop', x: 7.5, y: 2.6, w: 9.0, d: 2.8, h: 2.9, color: '#1d4ed8', accentColor: '#f8fafc', label: 'Press Conference Podium', actionId: 'media_interview', solid: true },
          { id: 'int-exit', kind: 'exit_mat', x: 10.5, y: 15.8, w: 3.0, d: 1.6, h: 0.1, color: '#0ea5e9', label: 'Exit to Football District', solid: false },
        ],
        npcs: [
          { id: 'media-host', name: 'David', roleLabel: 'Chief Football Correspondent', x: 12, y: 7.4, skinTone: '#e8be96', hairColor: '#64748b', shirtColor: '#334155', trouserColor: '#0f172a', greeting: 'Cameras are rolling whenever you are ready to take questions from the press.', actionId: 'media_interview' },
        ],
      };

    case 'fa_hq':
      return {
        id: 'fa_hq',
        title: 'Football Association HQ & International Wing',
        subtitle: 'National Team Call-Ups, Camp Prep & Gala Awards Hall',
        width: 24,
        depth: 18,
        floorColorA: '#d9d3c7',
        floorColorB: '#ccc5b7',
        wallColorLeft: '#1e3a5f',
        wallColorRight: '#172e4d',
        trimColor: '#facc15',
        spawnX: 12,
        spawnY: 14.2,
        exitX: 12,
        exitY: 16.4,
        props: [
          { id: 'fa-trophy', kind: 'trophy_case', x: 8.8, y: 3.0, w: 6.4, d: 2.4, h: 2.6, color: '#0f172a', accentColor: '#facc15', label: 'National Team Selection Desk', actionId: 'fa_international', solid: true },
          { id: 'int-exit', kind: 'exit_mat', x: 10.5, y: 15.8, w: 3.0, d: 1.6, h: 0.1, color: '#0ea5e9', label: 'Exit to City Centre', solid: false },
        ],
        npcs: [
          { id: 'fa-dir', name: 'Technical Director', roleLabel: 'National Team Staff', x: 12, y: 7.4, skinTone: '#d4a373', hairColor: '#334155', shirtColor: '#1e3a5f', trouserColor: '#0f172a', greeting: 'National selectors track every club performance. Check your international standing here.', actionId: 'fa_international' },
        ],
      };

    case 'barbershop':
      return {
        id: 'barbershop',
        title: 'Crown Cutz Barbershop & Salon',
        subtitle: 'Fresh Matchday Cut, Grooming & Local Buzz',
        width: 20,
        depth: 16,
        floorColorA: '#d6d3cd',
        floorColorB: '#334155',
        wallColorLeft: '#e7e2d8',
        wallColorRight: '#d6cfc2',
        trimColor: '#b91c1c',
        spawnX: 10,
        spawnY: 12.6,
        exitX: 10,
        exitY: 14.5,
        props: [
          { id: 'barber-1', kind: 'barber_chair', x: 5.5, y: 4.0, w: 2.8, d: 2.4, h: 1.6, color: '#991b1b', accentColor: '#e2e8f0', label: 'Matchday Trim & Style (€85)', actionId: 'barber_trim', solid: true },
          { id: 'barber-2', kind: 'barber_chair', x: 11.5, y: 4.0, w: 2.8, d: 2.4, h: 1.6, color: '#991b1b', accentColor: '#e2e8f0', label: 'VIP Styling & Grooming (€180)', actionId: 'barber_vip', solid: true },
          { id: 'int-exit', kind: 'exit_mat', x: 8.5, y: 13.8, w: 3.0, d: 1.6, h: 0.1, color: '#0ea5e9', label: 'Exit to Street', solid: false },
        ],
        npcs: [
          { id: 'barber-npc', name: 'Toby', roleLabel: 'Master Barber', x: 8.8, y: 6.4, skinTone: '#8d5524', hairColor: '#111827', shirtColor: '#111827', trouserColor: '#1e293b', greeting: 'Need a sharp fade before the cameras hit this weekend? Hop in the chair!', actionId: 'barber_trim' },
        ],
      };

    case 'supermarket':
      return {
        id: 'supermarket',
        title: 'FreshMart Supermarket',
        subtitle: 'Everyday Nutrition, Sports Hydration & Household Supplies',
        width: 24,
        depth: 18,
        floorColorA: '#e5e7eb',
        floorColorB: '#d8dde3',
        wallColorLeft: '#f1f5f9',
        wallColorRight: '#e2e8f0',
        trimColor: '#15803d',
        spawnX: 12,
        spawnY: 14.2,
        exitX: 12,
        exitY: 16.4,
        props: [
          { id: 'sup-aisle-1', kind: 'display_rack', x: 3.5, y: 3.5, w: 6.0, d: 2.2, h: 2.0, color: '#15803d', accentColor: '#fde047', label: 'Pro Nutrition & Recovery Pack (€120)', actionId: 'buy_groceries', solid: true },
          { id: 'sup-aisle-2', kind: 'display_rack', x: 14.5, y: 3.5, w: 6.0, d: 2.2, h: 2.0, color: '#0284c7', accentColor: '#bae6fd', label: 'Everyday Essentials (€65)', actionId: 'buy_essentials', solid: true },
          { id: 'int-exit', kind: 'exit_mat', x: 10.5, y: 15.8, w: 3.0, d: 1.6, h: 0.1, color: '#0ea5e9', label: 'Exit to Residential Street', solid: false },
        ],
        npcs: [
          { id: 'sup-clerk', name: 'Hannah', roleLabel: 'Store Assistant', x: 12, y: 7.4, skinTone: '#f1d0b5', hairColor: '#92400e', shirtColor: '#15803d', trouserColor: '#1e293b', greeting: 'Fresh organic produce and sports recovery drinks just arrived in aisle one!', actionId: 'buy_groceries' },
        ],
      };

    case 'recreation_lounge':
      return {
        id: 'recreation_lounge',
        title: 'Parkside Recreation Club & Games Lounge',
        subtitle: 'Indoor Snakes & Ladders Hall, Chess Parlour & Table Football',
        width: 24,
        depth: 18,
        floorColorA: '#cbbba2',
        floorColorB: '#bda98d',
        wallColorLeft: '#efe8db',
        wallColorRight: '#dfd5c3',
        trimColor: '#92400e',
        spawnX: 12,
        spawnY: 14.2,
        exitX: 12,
        exitY: 16.4,
        props: [
          {
            id: 'rec-snakes-tbl',
            kind: 'dining_table',
            x: 3.0,
            y: 3.5,
            w: 5.0,
            d: 3.2,
            h: 1.25,
            color: '#92400e',
            accentColor: '#fde047',
            label: 'Snakes & Ladders Table · Play vs AI or 2P',
            actionId: 'play_snakes_ladders',
            solid: true,
          },
          {
            id: 'rec-chess-tbl',
            kind: 'dining_table',
            x: 10.0,
            y: 3.5,
            w: 4.4,
            d: 3.2,
            h: 1.25,
            color: '#475569',
            accentColor: '#f8fafc',
            label: 'Club Chess Parlour Table',
            actionId: 'play_chess',
            solid: true,
          },
          {
            id: 'rec-foosball',
            kind: 'gaming_console',
            x: 16.4,
            y: 3.5,
            w: 4.8,
            d: 3.0,
            h: 1.35,
            color: '#15803d',
            accentColor: '#facc15',
            label: 'Indoor Table Football Cabinet',
            actionId: 'play_table_football',
            solid: true,
          },
          {
            id: 'rec-sofa',
            kind: 'sofa',
            x: 3.2,
            y: 10.2,
            w: 4.8,
            d: 2.2,
            h: 1.3,
            color: '#1e3a5f',
            accentColor: '#38bdf8',
            label: 'Lounge Reading & Rest Corner',
            actionId: 'sofa_relax',
            solid: true,
          },
          {
            id: 'rec-refreshments',
            kind: 'counter',
            x: 15.8,
            y: 10.2,
            w: 5.2,
            d: 2.2,
            h: 1.5,
            color: '#78350f',
            accentColor: '#fde68a',
            label: 'Club Coffee & Tea Bar (€45)',
            actionId: 'cafe_meal',
            solid: true,
          },
          {
            id: 'int-exit',
            kind: 'exit_mat',
            x: 10.5,
            y: 15.8,
            w: 3.0,
            d: 1.6,
            h: 0.1,
            color: '#0ea5e9',
            label: 'Exit to Recreation Park',
            solid: false,
          },
        ],
        npcs: [
          {
            id: 'rec-host-nadia',
            name: 'Nadia',
            roleLabel: 'Games Lounge Host',
            x: 6.2,
            y: 7.8,
            skinTone: '#d4a373',
            hairColor: '#2c1e16',
            shirtColor: '#db2777',
            trouserColor: '#1e293b',
            greeting: 'Welcome inside! Our Snakes & Ladders, Chess, and Table Football tables are ready whenever you want to play.',
            actionId: 'play_snakes_ladders',
          },
          {
            id: 'rec-chess-arthur',
            name: 'Viktor',
            roleLabel: 'Club Chess Captain',
            x: 12.2,
            y: 7.8,
            skinTone: '#e8be96',
            hairColor: '#64748b',
            shirtColor: '#1e3a8a',
            trouserColor: '#0f172a',
            greeting: 'Quiet indoor tables make for the sharpest endgames. Care for a match?',
            actionId: 'play_chess',
          },
        ],
      };

    case 'sports_centre':
      return {
        id: 'sports_centre',
        title: 'Community Sports Arena & Aquatic Centre',
        subtitle: 'Indoor Football, Swimming Recovery & Local Tournaments',
        width: 24,
        depth: 18,
        floorColorA: '#c29a6b',
        floorColorB: '#b48c5d',
        wallColorLeft: '#dbeafe',
        wallColorRight: '#bfdbfe',
        trimColor: '#ea580c',
        spawnX: 12,
        spawnY: 14.2,
        exitX: 12,
        exitY: 16.4,
        props: [
          { id: 'sc-pool', kind: 'recovery_pod', x: 3.0, y: 3.2, w: 6.5, d: 4.0, h: 1.0, color: '#0284c7', accentColor: '#e0f2fe', label: 'Recovery Lap Swim', actionId: 'swim_recovery', solid: true },
          { id: 'sc-gym', kind: 'gym_rack', x: 14.5, y: 3.2, w: 6.0, d: 3.4, h: 2.2, color: '#334155', accentColor: '#f97316', label: 'Indoor Kickabout & Skills', actionId: 'recreational_football', solid: true },
          { id: 'int-exit', kind: 'exit_mat', x: 10.5, y: 15.8, w: 3.0, d: 1.6, h: 0.1, color: '#0ea5e9', label: 'Exit to Sports District', solid: false },
        ],
        npcs: [
          { id: 'sc-coach', name: 'Coach Malik', roleLabel: 'Community Organizer', x: 12, y: 7.6, skinTone: '#6f4224', hairColor: '#111827', shirtColor: '#ea580c', trouserColor: '#1e293b', greeting: 'Local players love seeing a pro drop in! Join a light swim or a 5-a-side game.', actionId: 'recreational_football' },
        ],
      };

    case 'luxury_hotel':
    case 'cafe_restaurant':
    default: {
      const isLuxury = interiorId === 'luxury_hotel';
      return {
        id: interiorId,
        title: isLuxury ? 'Étoile Luxury Restaurant & Hotel' : 'Neighbourhood Café & Bistro',
        subtitle: isLuxury
          ? 'Fine Dining, VIP Lounge, Private Entrance & Gala Events'
          : 'Coffee, Dining, Meet Friends, Teammates & Family',
        width: 24,
        depth: 18,
        floorColorA: isLuxury ? '#5c4333' : '#967653',
        floorColorB: isLuxury ? '#4d3729' : '#856746',
        wallColorLeft: isLuxury ? '#2c221e' : '#e6dccb',
        wallColorRight: isLuxury ? '#1f1815' : '#d6cab6',
        trimColor: isLuxury ? '#d4af37' : '#92400e',
        spawnX: 12,
        spawnY: 14.2,
        exitX: 12,
        exitY: 16.4,
        props: [
          { id: 'caf-tbl-1', kind: 'dining_table', x: 4.0, y: 4.5, w: 4.2, d: 3.0, h: 1.3, color: isLuxury ? '#7c2d12' : '#78350f', accentColor: '#fef3c7', label: isLuxury ? 'Fine Dining Dinner (€340)' : 'Artisan Coffee & Meal (€45)', actionId: isLuxury ? 'luxury_dining' : 'cafe_meal', solid: true },
          { id: 'caf-tbl-2', kind: 'dining_table', x: 15.0, y: 4.5, w: 4.5, d: 3.0, h: 1.3, color: isLuxury ? '#7c2d12' : '#78350f', accentColor: '#fef3c7', label: 'Meet Friends / Teammates / Partner', actionId: 'social_meetup', solid: true },
          { id: 'int-exit', kind: 'exit_mat', x: 10.5, y: 15.8, w: 3.0, d: 1.6, h: 0.1, color: '#0ea5e9', label: 'Exit to Street', solid: false },
        ],
        npcs: [
          { id: 'caf-host', name: isLuxury ? 'Laurent' : 'Sofia', roleLabel: isLuxury ? 'Maître D’' : 'Barista & Host', x: 12, y: 7.8, skinTone: '#e8be96', hairColor: '#2c1e16', shirtColor: isLuxury ? '#111827' : '#78350f', trouserColor: '#0f172a', greeting: isLuxury ? 'Your private table is prepared — discreet service guaranteed.' : 'Fresh espresso and warm food ready whenever you want to unwind!', actionId: isLuxury ? 'luxury_dining' : 'cafe_meal' },
        ],
      };
    }
  }
}

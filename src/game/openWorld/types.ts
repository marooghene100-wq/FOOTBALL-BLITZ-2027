/**
 * FOOTBALL BLITZ 2027 — Open World Player Career Expansion Types
 *
 * Strictly extends the existing PlayerCareerSave without duplicating
 * finance, condition/energy, calendar, lifestyle, phone, or relationship state.
 */

import type { LeagueId } from '../../data/football/types';
import type { PlayerCareerWorldLocationId } from '../playerCareerPhoneTypes';

export type OpenWorldDistrictId =
  | 'residential'
  | 'football'
  | 'city_centre'
  | 'local_sports'
  | 'recreation';

export type OpenWorldInteriorId =
  | 'apartment'
  | 'shopping_mall'
  | 'stadium'
  | 'training_complex'
  | 'cafe_restaurant'
  | 'car_showroom'
  | 'property_agency'
  | 'agent_office'
  | 'media_centre'
  | 'sports_centre'
  | 'sponsorship_hq'
  | 'fa_hq'
  | 'barbershop'
  | 'supermarket'
  | 'luxury_hotel'
  | 'recreation_lounge';

export type OpenWorldTimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export type OpenWorldWeatherKind = 'clear' | 'overcast' | 'rain' | 'snow';

export type FameTierId =
  | 'unknown'
  | 'recognised'
  | 'famous_international'
  | 'global_superstar';

export type SecurityUpgradeId =
  | 'home_alarm'
  | 'gated_access'
  | 'private_driver'
  | 'personal_bodyguard'
  | 'elite_security_detail';

export type BuildingMaterialKind =
  | 'red_brick'
  | 'warm_stucco'
  | 'limestone'
  | 'modern_glass'
  | 'concrete_panel'
  | 'terracotta_plaster'
  | 'timber_stone'
  | 'marble_facade'
  | 'steel_cladding';

export type RoofStyleKind =
  | 'flat_cornice'
  | 'gabled'
  | 'hipped'
  | 'mansard'
  | 'dome'
  | 'stadium_bowl'
  | 'terraced_setback'
  | 'glass_atrium';

export type ArchitecturalArchetype =
  | 'player_apartment'
  | 'residential_terrace'
  | 'luxury_tower'
  | 'detached_house'
  | 'shop_row'
  | 'supermarket'
  | 'cafe_bistro'
  | 'stadium'
  | 'training_complex'
  | 'indoor_dome'
  | 'medical_centre'
  | 'club_hq'
  | 'shopping_mall'
  | 'cinema_arcade'
  | 'luxury_hotel'
  | 'car_showroom'
  | 'office_tower'
  | 'agency_hq'
  | 'media_studio'
  | 'transit_station'
  | 'sports_arena'
  | 'park_pavilion';

export interface BuildingSectionSpec {
  /** Offset relative to building origin (world units) */
  ox: number;
  oy: number;
  /** Section footprint width (X) and depth (Y) */
  w: number;
  d: number;
  /** Base elevation Z and height H */
  baseZ: number;
  height: number;
  material: BuildingMaterialKind;
  wallColor: string;
  trimColor: string;
  roofColor: string;
  roofStyle: RoofStyleKind;
  windowRows: number;
  windowColsX: number;
  windowColsY: number;
  hasBalconies?: boolean;
  hasAwning?: boolean;
  awningColor?: string;
  hasRooftopDetails?: boolean;
  accentColor?: string;
}

export interface WorldBuilding {
  id: string;
  name: string;
  shortLabel: string;
  district: OpenWorldDistrictId;
  archetype: ArchitecturalArchetype;
  /** Ground origin in world units */
  x: number;
  y: number;
  w: number;
  d: number;
  /** Solid ground collision bounds (flush on ground plane) */
  collision: { minX: number; minY: number; maxX: number; maxY: number };
  /** Front door / interaction anchor on clear pavement */
  entrance: { x: number; y: number; facing: 'south' | 'north' | 'east' | 'west'; radius: number };
  /** Multi-part composite architectural structure (never a single primitive box) */
  sections: BuildingSectionSpec[];
  /** Connected detailed 2.5D interior (if enterable) */
  interiorId: OpenWorldInteriorId | null;
  /** Linked smartphone location id if applicable */
  phoneLocationId?: PlayerCareerWorldLocationId;
  /** Role tag for quick filtering & actions */
  serviceKind:
    | 'residence'
    | 'supermarket'
    | 'barbershop'
    | 'cafe'
    | 'restaurant'
    | 'luxury_restaurant'
    | 'laundry'
    | 'gym'
    | 'stadium'
    | 'training_ground'
    | 'indoor_training'
    | 'medical_rehab'
    | 'club_offices'
    | 'merch_shop'
    | 'youth_academy'
    | 'media_centre'
    | 'fa_hq'
    | 'shopping_mall'
    | 'clothing_store'
    | 'sportswear_boots'
    | 'electronics_store'
    | 'furniture_store'
    | 'jewellery_store'
    | 'cinema_entertainment'
    | 'hotel'
    | 'car_showroom'
    | 'property_agency'
    | 'agent_office'
    | 'sponsorship_hq'
    | 'photo_studio'
    | 'event_venue'
    | 'sports_centre'
    | 'amateur_club'
    | 'recreation_centre'
    | 'transit_station'
    | 'residential_neighbour';
  signText?: string;
  privateEntrance?: boolean;
  clubBranded?: boolean;
  description: string;
}

export type RoadCategoryKind =
  | 'main'
  | 'secondary'
  | 'residential'
  | 'one_way'
  | 'two_way'
  | 'pedestrian'
  | 'service'
  | 'access'
  | 'car_park'
  | 'roundabout';

export type DriveSide = 'left' | 'right';

export interface CountryTrafficRules {
  country: string;
  driveSide: DriveSide;
  driverSeatSide: 'left' | 'right';
  roundaboutDirection: 'clockwise' | 'counterclockwise';
  speedUnit: 'mph' | 'kmh';
  signStyle: 'uk' | 'eu' | 'us';
  crossingStyle: 'uk_pelican_zebra' | 'continental';
}

export interface WorldRoadSegment {
  id: string;
  x: number;
  y: number;
  w: number;
  d: number;
  orientation: 'horizontal' | 'vertical' | 'plaza' | 'footpath' | 'bridge';
  category: RoadCategoryKind;
  lanes: number;
  oneWayDirection?: 1 | -1;
  speedLimitDisplay: number;
  speedLimitWorld: number;
  hasCrosswalk?: boolean;
  hasTramTrack?: boolean;
  hasBusLane?: boolean;
  district?: OpenWorldDistrictId;
}

export type IntersectionControlKind =
  | '4way_signal'
  | '3way_giveway'
  | 'oneway_junction'
  | 'roundabout';

export interface WorldIntersectionSpec {
  id: string;
  kind: IntersectionControlKind;
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
  /** Roundabout specific radii (when kind === 'roundabout') */
  outerRadius?: number;
  islandRadius?: number;
  /** Phase offset in seconds for green-wave coordination */
  phaseOffsetSec?: number;
  /** Road arms connected to this junction */
  arms: Array<'north' | 'south' | 'east' | 'west'>;
  district: OpenWorldDistrictId;
  label?: string;
}

export interface PedestrianCrossingSpec {
  id: string;
  kind: 'zebra' | 'pelican_signal';
  /** Center of crossing on the carriageway */
  x: number;
  y: number;
  /** 'x' means pedestrians walk along X (crossing a vertical road); 'y' means pedestrians walk along Y (crossing a horizontal road) */
  walkAxis: 'x' | 'y';
  /** Length across the road */
  span: number;
  /** Width of striped crossing zone */
  width: number;
  /** Safe waiting pavement pad on each side */
  waitA: { x: number; y: number };
  waitB: { x: number; y: number };
  /** Linked intersection signal ID if signal-controlled */
  intersectionId?: string;
  /** Which road axis cars travel on across this crossing ('x' or 'y') */
  roadTrafficAxis: 'x' | 'y';
  district: OpenWorldDistrictId;
  /** Optional call button pressed timestamp (when player activates crossing) */
  buttonRequestedAt?: number;
}

export interface ParkingBaySpec {
  id: string;
  x: number;
  y: number;
  w: number;
  d: number;
  axis: 'x' | 'y';
  isDisabled?: boolean;
  occupiedById?: string;
  district: OpenWorldDistrictId;
}

export type RoadSignKind =
  | 'speed_limit'
  | 'stop'
  | 'give_way'
  | 'no_entry'
  | 'one_way'
  | 'parking'
  | 'disabled_parking'
  | 'pedestrian_crossing'
  | 'roundabout'
  | 'direction'
  | 'bus_stop';

export interface WorldZoneSurface {
  id: string;
  district: OpenWorldDistrictId;
  kind:
    | 'grass_park'
    | 'lake_water'
    | 'plaza_stone'
    | 'pitch_turf'
    | 'street_cage'
    | 'basketball_court'
    | 'tennis_court'
    | 'running_track'
    | 'skate_park'
    | 'parking_lot'
    | 'garden_beds'
    | 'picnic_lawn'
    | 'chess_plaza'
    | 'board_game_pavilion'
    | 'skill_arena';
  x: number;
  y: number;
  w: number;
  d: number;
  label?: string;
  interactiveId?: string;
  activityId?: OpenWorldActivityId;
  solidWater?: boolean;
}

export type OpenWorldGraphicsQuality = 'high' | 'balanced' | 'lite';

export type VehicleCategory =
  | 'compact'
  | 'hatchback'
  | 'sedan'
  | 'executive'
  | 'suv'
  | 'luxury_suv'
  | 'sports'
  | 'supercar'
  | 'electric'
  | 'van'
  | 'taxi'
  | 'bus'
  | 'club_bus'
  | 'commercial'
  | 'tram';

export type NpcHairStyle = 'short' | 'fade' | 'long' | 'bun' | 'curly' | 'cap' | 'beanie';
export type NpcOutfitStyle = 'casual' | 'jacket' | 'hoodie' | 'suit' | 'jersey' | 'coat' | 'sportswear';
export type NpcAccessory =
  | 'none'
  | 'backpack'
  | 'scarf'
  | 'shopping_bag'
  | 'camera'
  | 'briefcase'
  | 'sunglasses'
  | 'coffee_cup';

export interface OpenWorldMatchAtmosphere {
  isMatchday: boolean;
  lastMatchOutcome: 'win' | 'draw' | 'loss' | null;
  nextOpponentName?: string;
}

export interface WorldProp {
  id: string;
  kind:
    | 'tree_oak'
    | 'tree_cypress'
    | 'tree_palm'
    | 'tree_birch'
    | 'bush_hedge'
    | 'street_lamp'
    | 'bench'
    | 'fountain'
    | 'bus_stop'
    | 'taxi_stand'
    | 'traffic_light'
    | 'cafe_table'
    | 'street_stall'
    | 'goal_post'
    | 'hoop'
    | 'statue'
    | 'flower_planter'
    | 'security_gate'
    | 'road_sign'
    | 'bollard'
    | 'club_banner'
    | 'drain_grate'
    | 'parked_car'
    | 'chess_table'
    | 'board_game_table'
    | 'court_fence_post'
    | 'court_floodlight'
    | 'activity_signboard'
    | 'foosball_kiosk';
  x: number;
  y: number;
  district: OpenWorldDistrictId;
  color?: string;
  secondaryColor?: string;
  liveryAccent?: string;
  vehicleKind?: VehicleCategory;
  axis?: 'x' | 'y';
  direction?: 1 | -1;
  scale?: number;
  label?: string;
  signKind?: RoadSignKind;
  interactiveTransport?: 'bus' | 'taxi' | 'metro';
  solidRadius?: number;
  isDisabledBay?: boolean;
}

export interface WorldDistrictMeta {
  id: OpenWorldDistrictId;
  customName: string;
  subtitle: string;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  spawnPoint: { x: number; y: number };
  accentColor: string;
}

export type NpcRoleKind =
  | 'neighbour'
  | 'supporter'
  | 'teammate'
  | 'coach'
  | 'friend'
  | 'street_vendor'
  | 'child_playing'
  | 'photographer'
  | 'bodyguard'
  | 'shopper'
  | 'journalist'
  | 'security_guard';

export interface WorldNpc {
  id: string;
  name: string;
  role: NpcRoleKind;
  district: OpenWorldDistrictId;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  targetX: number;
  targetY: number;
  speed: number;
  facingAngle: number;
  walkPhase: number;
  pauseTimer: number;
  behavior:
    | 'patrol'
    | 'cafe_sit'
    | 'bench_sit'
    | 'park_stroll'
    | 'kickabout'
    | 'vendor_idle'
    | 'escort_player'
    | 'approach_fan'
    | 'chat_pair'
    | 'bus_wait'
    | 'jogger'
    | 'shop_browse'
    | 'crosswalk_walk'
    | 'stadium_fan';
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
  /** True only on frames when the NPC physically steps forward (prevents idle walk-in-place) */
  isActuallyMoving?: boolean;
  recognisesPlayer: boolean;
  fanRequestKind?: 'photo' | 'autograph' | 'signed_shirt' | 'chat';
  requestFulfilled?: boolean;
  dialogueLine: string;
  speechBubble?: string | null;
  speechTimer?: number;
  /** Pedestrian crossing navigation state */
  crossingState?: 'pavement' | 'waiting_crossing' | 'crossing';
  activeCrossingId?: string | null;
  crossingTargetSide?: 'A' | 'B';
  crossingWaitTimer?: number;
  /** Playable activity invitation & ambient activity role */
  inviteActivityId?: OpenWorldActivityId;
  activityRole?:
    | 'playing_football'
    | 'playing_chess'
    | 'playing_board_game'
    | 'watching_match'
    | 'sitting_bench'
    | 'chatting'
    | 'jogging'
    | 'activity_host';
}

export interface WorldTrafficVehicle {
  id: string;
  kind: VehicleCategory;
  x: number;
  y: number;
  vx: number;
  vy: number;
  axis: 'x' | 'y';
  direction: 1 | -1;
  color: string;
  secondaryColor?: string;
  liveryAccent?: string;
  brandName?: string;
  districtTag?: OpenWorldDistrictId;
  length: number;
  width: number;
  laneCoord: number;
  minCoord: number;
  maxCoord: number;
  speed: number;
  currentSpeed?: number;
  wheelAngle?: number;
  isBraking?: boolean;
  isReversing?: boolean;
  turnSignal?: 'none' | 'left' | 'right';
  suspensionPhase?: number;
  /** Full 2D heading angle in world radians (0 = +X east, PI/2 = +Y south) */
  headingRad?: number;
  /** Current road segment ID the vehicle is driving on */
  currentRoadId?: string;
  /** Current navigation mode */
  navMode?: 'lane' | 'turning' | 'roundabout' | 'recovering';
  /** Active roundabout state when circulating */
  roundaboutId?: string | null;
  roundaboutAngle?: number;
  roundaboutTargetExitArm?: 'north' | 'south' | 'east' | 'west' | null;
  /** Active smooth intersection turn arc state */
  turnProgress?: number;
  turnFromX?: number;
  turnFromY?: number;
  turnCtrlX?: number;
  turnCtrlY?: number;
  turnToX?: number;
  turnToY?: number;
  turnNextAxis?: 'x' | 'y';
  turnNextDir?: 1 | -1;
  turnNextLaneCoord?: number;
  turnNextMinCoord?: number;
  turnNextMaxCoord?: number;
  turnNextRoadId?: string;
  /** Stuck & recovery tracking */
  stuckTimer?: number;
  recoveryTimer?: number;
  lastCollisionAt?: number;
  /** Active in current time-of-day/district density pool */
  activeInPool?: boolean;
  /** Off-screen hold state when waiting for a clear, off-camera entry lane */
  awaitingOffscreenEntry?: boolean;
  /** Horn cooldown timestamp for subtle audio feedback */
  lastHornAt?: number;
}

export interface InteriorProp {
  id: string;
  kind:
    | 'sofa'
    | 'bed'
    | 'tv_console'
    | 'dining_table'
    | 'desk'
    | 'counter'
    | 'display_rack'
    | 'car_display'
    | 'gym_rack'
    | 'physio_table'
    | 'trophy_case'
    | 'press_backdrop'
    | 'pitch_view_window'
    | 'potted_plant'
    | 'barber_chair'
    | 'recovery_pod'
    | 'security_panel'
    | 'fridge'
    | 'cooker'
    | 'shower'
    | 'wardrobe'
    | 'gaming_console'
    | 'mirror'
    | 'exit_mat';
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  color: string;
  accentColor?: string;
  label?: string;
  actionId?: string;
  solid?: boolean;
}

export interface InteriorSceneSpec {
  id: OpenWorldInteriorId;
  title: string;
  subtitle: string;
  width: number;
  depth: number;
  floorColorA: string;
  floorColorB: string;
  wallColorLeft: string;
  wallColorRight: string;
  trimColor: string;
  spawnX: number;
  spawnY: number;
  exitX: number;
  exitY: number;
  props: InteriorProp[];
  npcs: Array<{
    id: string;
    name: string;
    roleLabel: string;
    x: number;
    y: number;
    skinTone: string;
    hairColor: string;
    shirtColor: string;
    trouserColor: string;
    greeting: string;
    actionId?: string;
    walkPhase?: number;
    isMoving?: boolean;
    facingDir?: number;
    anchorX?: number;
    anchorY?: number;
  }>;
}

export interface CityArchitectureTheme {
  cityId: string;
  cityName: string;
  country: string;
  leagueId: LeagueId;
  inspirationNote: string;
  layoutVariant: 0 | 1 | 2 | 3;
  districtNames: Record<OpenWorldDistrictId, string>;
  primaryBrickMaterial: BuildingMaterialKind;
  commercialMaterial: BuildingMaterialKind;
  residentialPalette: string[];
  commercialPalette: string[];
  roofPalette: string[];
  trimPalette: string[];
  roadColor: string;
  pavementColor: string;
  plazaColor: string;
  grassColor: string;
  waterColor: string;
  treeKind: 'tree_oak' | 'tree_cypress' | 'tree_palm';
  transitName: string;
  transitKind: 'bus' | 'tram' | 'metro';
  taxiColor: string;
  busColor: string;
  sunWarmth: string;
  ambientSkyTint: string;
  cafeCultureLabel: string;
}

export interface OpenWorldMapData {
  theme: CityArchitectureTheme;
  trafficRules: CountryTrafficRules;
  width: number;
  height: number;
  districts: Record<OpenWorldDistrictId, WorldDistrictMeta>;
  roads: WorldRoadSegment[];
  intersections: WorldIntersectionSpec[];
  crossings: PedestrianCrossingSpec[];
  parkingBays: ParkingBaySpec[];
  zones: WorldZoneSurface[];
  buildings: WorldBuilding[];
  props: WorldProp[];
  trafficLanes: WorldTrafficVehicle[];
}

export interface PlayerSecurityState {
  ownedUpgrades: SecurityUpgradeId[];
  bodyguardActive: boolean;
  privateEntranceUnlocked: boolean;
  weeklySecurityCost: number;
  settledWeekKeys: string[];
  incidentsHandled: number;
}

export interface SecurityUpgradeDefinition {
  id: SecurityUpgradeId;
  name: string;
  description: string;
  purchaseCost: number;
  weeklyUpkeep: number;
  protectionScore: number;
  recommendedFameTier: FameTierId;
  unlocksBodyguard?: boolean;
  unlocksPrivateEntrance?: boolean;
}

export interface PlayerOpenWorldState {
  cityId: string;
  currentDistrict: OpenWorldDistrictId;
  playerX: number;
  playerY: number;
  facingAngle: number;
  activeInteriorId: OpenWorldInteriorId | null;
  activeInteriorBuildingId: string | null;
  activeVehicleId: string | null;
  activeResidenceId: string | null;
  timeOfDay: OpenWorldTimeOfDay;
  weather: OpenWorldWeatherKind;
  security: PlayerSecurityState;
  visitedDistrictIds: OpenWorldDistrictId[];
  visitedBuildingIds: string[];
  discoveredLandmarks: string[];
  npcInteractionCount: number;
  fanPhotosTaken: number;
  autographsSigned: number;
  shirtsSigned: number;
  streetGamesPlayed: number;
  lastActivityDayByKey: Record<string, number>;
  recentWorldLog: string[];
  /** Authoritative real-time clock, player needs, and family household life simulation */
  lifeSim?: OpenWorldLifeSimState;
  /** Open-world mini-games, street football progression, achievements & cosmetic unlocks */
  activityProgress?: OpenWorldActivityProgressState;
}

export type OpenWorldActivityId =
  | 'street_5v5'
  | 'street_3v3'
  | 'chess'
  | 'snakes_ladders'
  | 'table_football'
  | 'basketball_shoot'
  | 'penalty_shootout'
  | 'target_practice'
  | 'crossbar_challenge'
  | 'keepy_uppies'
  | 'juggling_challenge'
  | 'sprint_race'
  | 'reaction_challenge';

export type OpenWorldActivityCategory =
  | 'street_football'
  | 'board_game'
  | 'football_skill'
  | 'arcade_sport';

export interface OpenWorldActivityRecord {
  plays: number;
  wins: number;
  bestScore: number;
  lastPlayedDay: number;
}

export interface OpenWorldActivityProgressState {
  records: Partial<Record<OpenWorldActivityId, OpenWorldActivityRecord>>;
  unlockedCosmeticIds: string[];
  equippedCosmeticId: string | null;
  achievements: string[];
  totalActivitiesCompleted: number;
  totalStreetGoals: number;
  totalActivityEarnings: number;
}

export interface OpenWorldMapWaypoint {
  id: string;
  label: string;
  district: OpenWorldDistrictId;
  x: number;
  y: number;
  category: 'street_football' | 'board_game' | 'football_skill' | 'arcade_sport' | 'shop' | 'landmark';
  activityId?: OpenWorldActivityId;
}

export type PlayerNeedKey = 'energy' | 'hunger' | 'hygiene' | 'social' | 'fun' | 'comfort';

export interface PlayerNeedsState {
  energy: number;   // 0..100
  hunger: number;   // 0..100 (100 = well fed, 0 = hungry)
  hygiene: number;  // 0..100
  social: number;   // 0..100
  fun: number;      // 0..100
  comfort: number;  // 0..100
  /** Rate-limit map (total elapsed game minutes) per need to avoid notification spam */
  lastLowNeedAlertMin: Partial<Record<PlayerNeedKey, number>>;
}

export interface WorldClockState {
  /** Authoritative minute within current day: 0..1439.999 (0 = 00:00, 480 = 08:00) */
  minuteOfDay: number;
  /** Monotonic total in-game minutes elapsed across the career open world */
  totalElapsedMinutes: number;
  /** Total in-game days progressed via clock rollover or sleep */
  totalDaysElapsed: number;
  /** True when user has explicitly paused clock or during modal/sleep transition */
  paused: boolean;
}

export type ParentNpcRole = 'mother' | 'father';

export type ParentScheduleLocation =
  | 'home_bedroom'
  | 'home_kitchen'
  | 'home_living'
  | 'work_city'
  | 'errands'
  | 'sleeping';

export interface ParentNpcProfile {
  id: string;
  role: ParentNpcRole;
  name: string;
  occupation: string;
  personality: string;
  traits: string[];
  skinTone: string;
  hairColor: string;
  shirtColor: string;
  trouserColor: string;
  /** 4-dimension relationship foundation reused across future social phases */
  friendship: number; // 0..100
  trust: number;      // 0..100
  affection: number;  // 0..100
  respect: number;    // 0..100
  /** Persistent interaction history / memories */
  memories: string[];
  invitedToNextMatch: boolean;
  lastInteractionGameMin: number;
}

export type HouseholdHomeTier =
  | 'family_home'
  | 'small_apartment'
  | 'modern_apartment'
  | 'luxury_penthouse'
  | 'luxury_mansion';

export interface FamilyHouseholdState {
  livingWithParents: boolean;
  homeTier: HouseholdHomeTier;
  bedQuality: 1 | 2 | 3;
  parents: ParentNpcProfile[];
  learnedRecipes: string[];
  activeOutfitStyle: 'casual' | 'streetwear' | 'training_kit' | 'smart_evening';
  cookingSkill: number; // 0..100
  gamingSkill: number;  // 0..100
  lastSleepHours: number;
  lastSleepQuality: number; // 0..100
  houseworkHelpedCount: number;
  familyMealsShared: number;
}

export interface OpenWorldLifeSimState {
  clock: WorldClockState;
  needs: PlayerNeedsState;
  household: FamilyHouseholdState;
}

export type ParentInteractionKind =
  | 'talk'
  | 'eat_together'
  | 'watch_tv'
  | 'ask_advice'
  | 'discuss_football'
  | 'give_gift'
  | 'help_house'
  | 'invite_match'
  | 'invite_celebration';

export type HouseholdObjectActionKind =
  | 'bed_rest'
  | 'fridge_snack'
  | 'fridge_simple_meal'
  | 'fridge_check'
  | 'cooker_healthy_meal'
  | 'cooker_learn_recipe'
  | 'shower_refresh'
  | 'wardrobe_change'
  | 'tv_football'
  | 'tv_documentary'
  | 'console_play'
  | 'computer_news'
  | 'computer_tactics'
  | 'sofa_relax'
  | 'sofa_watch_tv'
  | 'mirror_inspect'
  | 'mirror_pep_talk';

export interface FameProfileSummary {
  tier: FameTierId;
  label: string;
  score: number;
  recognitionChance: number; // 0.05..0.92
  paparazziRisk: number; // 0..0.45
  recommendedSecurityScore: number;
  description: string;
}

export interface OpenWorldInteractionTarget {
  kind: 'building' | 'npc' | 'transport' | 'zone' | 'crossing' | 'interior_prop' | 'interior_exit' | 'interior_npc';
  id: string;
  title: string;
  subtitle: string;
  actionLabel: string;
  x: number;
  y: number;
  building?: WorldBuilding;
  npc?: WorldNpc;
  prop?: WorldProp;
  zone?: WorldZoneSurface;
  crossingId?: string;
  interiorProp?: InteriorProp;
  interiorNpcActionId?: string;
  activityId?: OpenWorldActivityId;
  activityBrief?: string;
}

export interface SecurityEncounterPrompt {
  id: string;
  title: string;
  description: string;
  severity: 'crowd_surge' | 'paparazzi_cluster' | 'uninvited_follower';
  hasBodyguard: boolean;
  hasPrivateEntrance: boolean;
}

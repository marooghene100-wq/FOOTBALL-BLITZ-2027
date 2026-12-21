import React, { useMemo, useState } from 'react';
import {
  Award,
  Bus,
  Car,
  CheckCircle2,
  Compass,
  Filter,
  MapPin,
  Navigation,
  Play,
  Shield,
  Shirt,
  Trophy,
  X,
} from 'lucide-react';
import {
  ALL_OPEN_WORLD_ACTIVITY_IDS,
  computeFameProfile,
  computeSecurityProtectionScore,
  getActivitiesForBuildingArchetype,
  getActivitiesForZoneInteractiveId,
  normalizeActivityProgress,
  OPEN_WORLD_ACHIEVEMENTS,
  OPEN_WORLD_ACTIVITIES,
  OPEN_WORLD_COSMETIC_REWARDS,
  type OpenWorldActivityCategory,
  type OpenWorldActivityId,
  type OpenWorldDistrictId,
  type OpenWorldMapData,
  type OpenWorldMapWaypoint,
} from '../../game/openWorld';
import {
  formatEuroCurrency,
  LIFESTYLE_SHOP_CATALOG,
  type PlayerCareerSave,
} from '../../game/playerCareer';

interface CityMapModalProps {
  save: PlayerCareerSave;
  map: OpenWorldMapData;
  playerX: number;
  playerY: number;
  activeWaypoint: OpenWorldMapWaypoint | null;
  onSelectWaypoint: (waypoint: OpenWorldMapWaypoint | null) => void;
  onFastTravel: (districtId: OpenWorldDistrictId, mode: 'bus' | 'taxi' | 'owned_car') => void;
  onEquipCosmetic?: (cosmeticId: string | null) => void;
  onClose: () => void;
}

type MapFilterCategory = 'all' | OpenWorldActivityCategory | 'venues';

interface MapPinItem {
  id: string;
  label: string;
  subtitle: string;
  x: number;
  y: number;
  district: OpenWorldDistrictId;
  filterGroup: Exclude<MapFilterCategory, 'all'>;
  color: string;
  badgeChar: string;
  activities: OpenWorldActivityId[];
}

const FILTER_OPTIONS: Array<{ id: MapFilterCategory; label: string; color: string }> = [
  { id: 'all', label: 'All Pins', color: '#38bdf8' },
  { id: 'street_football', label: 'Street Football', color: '#10b981' },
  { id: 'football_skill', label: 'Football Skills', color: '#22c55e' },
  { id: 'board_game', label: 'Board Games', color: '#eab308' },
  { id: 'arcade_sport', label: 'Arcade & Sport', color: '#f97316' },
  { id: 'venues', label: 'Key Venues', color: '#60a5fa' },
];

function categoryColor(cat: Exclude<MapFilterCategory, 'all'>): string {
  switch (cat) {
    case 'street_football':
      return '#10b981';
    case 'football_skill':
      return '#06b6d4';
    case 'board_game':
      return '#eab308';
    case 'arcade_sport':
      return '#f97316';
    case 'venues':
      return '#60a5fa';
  }
}

export const CityMapModal: React.FC<CityMapModalProps> = ({
  save,
  map,
  playerX,
  playerY,
  activeWaypoint,
  onSelectWaypoint,
  onFastTravel,
  onEquipCosmetic,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'map' | 'passport'>('map');
  const [filterCat, setFilterCat] = useState<MapFilterCategory>('all');
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  const fame = computeFameProfile(save);
  const ownedIds = (save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId);
  const ownedVehicle = LIFESTYLE_SHOP_CATALOG.find(
    (c) => c.category === 'vehicles' && ownedIds.includes(c.id)
  );
  const secScore = save.openWorld?.security
    ? computeSecurityProtectionScore(save.openWorld.security)
    : 0;
  const currentDistrict = save.openWorld?.currentDistrict ?? 'residential';
  const visitedDistricts = new Set(save.openWorld?.visitedDistrictIds ?? ['residential']);
  const activityProgress = useMemo(
    () => normalizeActivityProgress(save.openWorld?.activityProgress),
    [save.openWorld?.activityProgress]
  );

  // Build unified clickable destination pins for every activity zone and key city venue
  const allPins = useMemo<MapPinItem[]>(() => {
    const pins: MapPinItem[] = [];

    // 1. Outdoor activity zones (Street Courts, Chess Terrace, Board Game Pavilion, Skill Arena, etc.)
    for (const z of map.zones) {
      const acts = z.activityId
        ? Array.from(new Set([z.activityId, ...getActivitiesForZoneInteractiveId(z.interactiveId)]))
        : getActivitiesForZoneInteractiveId(z.interactiveId);
      if (acts.length === 0) continue;
      const primaryAct = OPEN_WORLD_ACTIVITIES[acts[0]];
      const cx = z.x + z.w * 0.5;
      const cy = z.y + z.d * 0.5;
      const badge =
        primaryAct.category === 'street_football'
          ? '⚽'
          : primaryAct.category === 'board_game'
            ? '♟'
            : primaryAct.category === 'football_skill'
              ? '🎯'
              : '🏀';
      pins.push({
        id: `zone:${z.id}`,
        label: z.label || primaryAct.title,
        subtitle: acts.map((id) => OPEN_WORLD_ACTIVITIES[id].shortTitle).join(' · '),
        x: cx,
        y: cy,
        district: z.district,
        filterGroup: primaryAct.category,
        color: categoryColor(primaryAct.category),
        badgeChar: badge,
        activities: acts,
      });
    }

    // 2. Notable buildings (Apartment, Stadium, Training, Arcade, Café, Mall, Showroom, Sports Centre)
    const keyBuildingIds = new Set([
      'bldg-player-apartment',
      'bldg-main-stadium',
      'bldg-training-ground',
      'bldg-cinema-arcade',
      'bldg-city-cafe',
      'bldg-local-sports',
      'bldg-recreation-centre',
      'bldg-amateur-club',
      'bldg-shopping-mall',
      'bldg-car-showroom',
    ]);
    for (const b of map.buildings) {
      const venueActs = getActivitiesForBuildingArchetype(b.serviceKind);
      if (!keyBuildingIds.has(b.id) && venueActs.length === 0) continue;
      const primaryCat: Exclude<MapFilterCategory, 'all'> =
        venueActs.length > 0 && !b.id.includes('apartment') && !b.id.includes('stadium')
          ? OPEN_WORLD_ACTIVITIES[venueActs[0]].category
          : 'venues';
      pins.push({
        id: `bldg:${b.id}`,
        label: b.name,
        subtitle:
          venueActs.length > 0
            ? `Activities: ${venueActs.map((id) => OPEN_WORLD_ACTIVITIES[id].shortTitle).join(' · ')}`
            : b.description,
        x: b.entrance.x,
        y: b.entrance.y,
        district: b.district,
        filterGroup: primaryCat,
        color: b.id === 'bldg-player-apartment' ? '#38bdf8' : b.id === 'bldg-main-stadium' ? '#22c55e' : categoryColor(primaryCat),
        badgeChar: b.id === 'bldg-player-apartment' ? 'H' : b.id === 'bldg-main-stadium' ? 'S' : venueActs.length > 0 ? '★' : 'V',
        activities: venueActs,
      });
    }

    return pins;
  }, [map]);

  const visiblePins = useMemo(
    () => (filterCat === 'all' ? allPins : allPins.filter((p) => p.filterGroup === filterCat)),
    [allPins, filterCat]
  );

  const selectedPin = useMemo(
    () => allPins.find((p) => p.id === selectedPinId) ?? visiblePins[0] ?? null,
    [allPins, selectedPinId, visiblePins]
  );

  const selectedPinDist = selectedPin
    ? Math.round(Math.hypot(selectedPin.x - playerX, selectedPin.y - playerY))
    : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${map.theme.cityName} City Map`}
      data-testid="ow-city-map-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2.5 sm:p-5"
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-white/20 bg-[#0b1526] p-4 sm:p-5 text-white shadow-2xl space-y-4">
        {/* Header + Tab Switcher */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h3 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide">
              {map.theme.cityName} · {map.theme.country}
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">{map.theme.inspirationNote}</p>
            <div className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
              {visitedDistricts.size}/5 Districts · {activityProgress.totalActivitiesCompleted} Activities Played · Fame: {fame.label} · Security {secScore}/100
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-white/15 bg-[#0f1c30] p-1">
              <button
                type="button"
                data-testid="ow-map-tab-map"
                onClick={() => setActiveTab('map')}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-extrabold cursor-pointer ${
                  activeTab === 'map'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Interactive Map
              </button>
              <button
                type="button"
                data-testid="ow-map-tab-passport"
                onClick={() => setActiveTab('passport')}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-extrabold cursor-pointer ${
                  activeTab === 'passport'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Activities & Outfits
              </button>
            </div>
            <button
              type="button"
              aria-label="Close city map"
              data-testid="ow-city-map-close-btn"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {activeTab === 'map' ? (
          <>
            {/* Category Filter Bar */}
            <div className="flex flex-wrap items-center gap-1.5" data-testid="ow-map-filters">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                <Filter className="h-3.5 w-3.5" />
                <span>Filter:</span>
              </span>
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`ow-map-filter-${opt.id}`}
                  onClick={() => setFilterCat(opt.id)}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold cursor-pointer ${
                    filterCat === opt.id
                      ? 'border-sky-300 bg-sky-500/25 text-white'
                      : 'border-white/12 bg-[#0f1c30] text-slate-300 hover:bg-[#172a47]'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: opt.color }}
                  />
                  <span>{opt.label}</span>
                </button>
              ))}
              {activeWaypoint && (
                <button
                  type="button"
                  onClick={() => onSelectWaypoint(null)}
                  className="ml-auto min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Clear GPS: {activeWaypoint.label}</span>
                </button>
              )}
            </div>

            {/* Interactive Schematic City Map + Selected Pin Sidebar */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
              <div className="lg:col-span-8 relative w-full aspect-[16/10] rounded-xl border border-white/15 bg-[#0f1b2e] overflow-hidden">
                <svg
                  viewBox={`0 0 ${map.width} ${map.height}`}
                  className="w-full h-full select-none"
                  aria-label="Interactive city map with clickable activity pins"
                >
                  {/* District Subtle Tints */}
                  {(Object.keys(map.districts) as OpenWorldDistrictId[]).map((distId) => {
                    const d = map.districts[distId];
                    const tint =
                      distId === 'residential'
                        ? '#1e293b'
                        : distId === 'football'
                          ? '#14332a'
                          : distId === 'city_centre'
                            ? '#272438'
                            : distId === 'local_sports'
                              ? '#1d3224'
                              : '#143038';
                    return (
                      <rect
                        key={`bg-${distId}`}
                        x={d.bounds.minX}
                        y={d.bounds.minY}
                        width={d.bounds.maxX - d.bounds.minX}
                        height={d.bounds.maxY - d.bounds.minY}
                        fill={tint}
                        stroke="#1e293b"
                        strokeWidth={0.5}
                      />
                    );
                  })}

                  {/* Zones */}
                  {map.zones.map((z) => (
                    <rect
                      key={z.id}
                      x={z.x}
                      y={z.y}
                      width={z.w}
                      height={z.d}
                      rx={1.5}
                      fill={
                        z.kind === 'lake_water'
                          ? '#1d6fa3'
                          : z.kind === 'pitch_turf' || z.kind === 'skill_arena'
                            ? '#1f8a3c'
                            : z.kind === 'street_cage'
                              ? '#3b5169'
                              : z.kind === 'basketball_court'
                                ? '#c25e28'
                                : z.kind === 'chess_plaza'
                                  ? '#a89f91'
                                  : z.kind === 'board_game_pavilion'
                                    ? '#92400e'
                                    : z.kind === 'grass_park' || z.kind === 'picnic_lawn'
                                      ? '#2c6838'
                                      : z.kind === 'plaza_stone'
                                        ? '#857f73'
                                        : '#475569'
                      }
                      opacity={0.86}
                    />
                  ))}

                  {/* Roads */}
                  {map.roads.map((r) => (
                    <rect
                      key={r.id}
                      x={r.x}
                      y={r.y}
                      width={r.w}
                      height={r.d}
                      fill={r.orientation === 'bridge' ? '#92400e' : '#334155'}
                    />
                  ))}

                  {/* Buildings */}
                  {map.buildings.map((b) => (
                    <rect
                      key={b.id}
                      x={b.x}
                      y={b.y}
                      width={b.w}
                      height={b.d}
                      rx={1}
                      fill={
                        b.id === 'bldg-player-apartment'
                          ? '#38bdf8'
                          : b.id === 'bldg-main-stadium'
                            ? '#22c55e'
                            : b.district === 'city_centre'
                              ? '#d97706'
                              : '#64748b'
                      }
                      stroke="#0f172a"
                      strokeWidth={0.65}
                    />
                  ))}

                  {/* Active GPS Waypoint Route Line + Pulsing Target */}
                  {activeWaypoint && (
                    <g>
                      <line
                        x1={playerX}
                        y1={playerY}
                        x2={activeWaypoint.x}
                        y2={activeWaypoint.y}
                        stroke="#facc15"
                        strokeWidth={1.1}
                        strokeDasharray="2.5 2"
                        opacity={0.85}
                      />
                      <circle
                        cx={activeWaypoint.x}
                        cy={activeWaypoint.y}
                        r={5.2}
                        fill="#facc15"
                        opacity={0.28}
                      />
                      <circle
                        cx={activeWaypoint.x}
                        cy={activeWaypoint.y}
                        r={2.8}
                        fill="none"
                        stroke="#facc15"
                        strokeWidth={1}
                      />
                    </g>
                  )}

                  {/* District Labels */}
                  {(Object.keys(map.districts) as OpenWorldDistrictId[]).map((distId) => {
                    const d = map.districts[distId];
                    const cx = (d.bounds.minX + d.bounds.maxX) * 0.5;
                    const cy =
                      distId === 'recreation' || distId === 'local_sports'
                        ? d.bounds.maxY - 4.5
                        : d.bounds.minY + 7.5;
                    return (
                      <text
                        key={distId}
                        x={cx}
                        y={cy}
                        textAnchor="middle"
                        fill="#e2e8f0"
                        fontSize="5.4"
                        fontWeight="800"
                        opacity={0.9}
                        style={{ paintOrder: 'stroke', stroke: '#09111f', strokeWidth: 2 }}
                      >
                        {d.customName}
                      </text>
                    );
                  })}

                  {/* Clickable Activity & Venue Pins */}
                  {visiblePins.map((pin) => {
                    const isSelected = selectedPin?.id === pin.id;
                    return (
                      <g
                        key={pin.id}
                        className="cursor-pointer"
                        onClick={() => setSelectedPinId(pin.id)}
                      >
                        {isSelected && (
                          <circle
                            cx={pin.x}
                            cy={pin.y}
                            r={5.4}
                            fill={pin.color}
                            opacity={0.32}
                          />
                        )}
                        <circle
                          cx={pin.x}
                          cy={pin.y}
                          r={isSelected ? 3.5 : 2.6}
                          fill={pin.color}
                          stroke="#ffffff"
                          strokeWidth={isSelected ? 1.1 : 0.7}
                        />
                        <title>{`${pin.label} — ${pin.subtitle}`}</title>
                      </g>
                    );
                  })}

                  {/* Live Player Position Marker */}
                  <circle cx={playerX} cy={playerY} r={4.6} fill="#38bdf8" opacity={0.35} />
                  <circle
                    cx={playerX}
                    cy={playerY}
                    r={2.4}
                    fill="#38bdf8"
                    stroke="#ffffff"
                    strokeWidth={0.95}
                  />
                </svg>
              </div>

              {/* Selected Destination Inspector & Quick Activity List */}
              <div className="lg:col-span-4 flex flex-col gap-2.5 rounded-xl border border-white/12 bg-[#0f1c30] p-3.5">
                {selectedPin ? (
                  <div className="space-y-2.5 border-b border-white/10 pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className="inline-block rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-950"
                          style={{ backgroundColor: selectedPin.color }}
                        >
                          {map.districts[selectedPin.district].customName}
                        </span>
                        <h4 className="mt-1 text-base font-extrabold text-white">
                          {selectedPin.label}
                        </h4>
                        <p className="text-[11px] text-slate-300">{selectedPin.subtitle}</p>
                      </div>
                      <span className="text-xs font-clock font-bold text-sky-300 tabular-nums shrink-0">
                        {selectedPinDist}m
                      </span>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        data-testid="ow-map-set-waypoint-btn"
                        onClick={() => {
                          onSelectWaypoint({
                            id: selectedPin.id,
                            label: selectedPin.label,
                            x: selectedPin.x,
                            y: selectedPin.y,
                            district: selectedPin.district,
                            category:
                              selectedPin.filterGroup === 'venues'
                                ? 'landmark'
                                : selectedPin.filterGroup,
                            activityId: selectedPin.activities[0],
                          });
                          onClose();
                        }}
                        className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 text-xs font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        <span>Set GPS Waypoint</span>
                      </button>
                      {selectedPin.district !== currentDistrict && (
                        <button
                          type="button"
                          onClick={() =>
                            onFastTravel(
                              selectedPin.district,
                              ownedVehicle ? 'owned_car' : 'bus'
                            )
                          }
                          className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/20 px-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/30 cursor-pointer"
                        >
                          <Compass className="h-3.5 w-3.5" />
                          <span>Travel</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}

                {/* Scrollable Quick Destination List */}
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Nearby & Featured Spots ({visiblePins.length})
                </div>
                <div className="max-h-48 lg:max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {visiblePins.map((pin) => {
                    const d = Math.round(Math.hypot(pin.x - playerX, pin.y - playerY));
                    const active = selectedPin?.id === pin.id;
                    return (
                      <button
                        key={pin.id}
                        type="button"
                        onClick={() => setSelectedPinId(pin.id)}
                        className={`w-full rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                          active
                            ? 'border-sky-400/70 bg-sky-500/20'
                            : 'border-white/8 bg-[#0b1526] hover:bg-[#13233d]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-xs font-bold text-white truncate">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: pin.color }}
                            />
                            <span className="truncate">{pin.label}</span>
                          </span>
                          <span className="text-[10px] font-clock text-slate-400 tabular-nums shrink-0">
                            {d}m
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                          {pin.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Five Connected Districts Fast Travel */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {(Object.keys(map.districts) as OpenWorldDistrictId[]).map((distId) => {
                const dist = map.districts[distId];
                const isHere = currentDistrict === distId;
                return (
                  <div
                    key={distId}
                    className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 ${
                      isHere
                        ? 'border-sky-400/60 bg-sky-500/15'
                        : 'border-white/12 bg-[#0f1c30]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1 text-xs font-bold text-white">
                        <MapPin className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                        <span className="truncate">{dist.customName}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">
                        {dist.subtitle}
                      </div>
                    </div>
                    {isHere ? (
                      <span className="text-[11px] font-bold text-sky-300">Current District</span>
                    ) : (
                      <button
                        type="button"
                        data-testid={`ow-map-travel-${distId}`}
                        onClick={() =>
                          onFastTravel(distId, ownedVehicle ? 'owned_car' : 'bus')
                        }
                        className="min-h-[36px] inline-flex items-center justify-center gap-1 rounded-lg bg-sky-600 px-2.5 text-[11px] font-bold text-white hover:bg-sky-500 cursor-pointer"
                      >
                        {ownedVehicle ? (
                          <>
                            <Car className="h-3.5 w-3.5" />
                            <span>Drive</span>
                          </>
                        ) : (
                          <>
                            <Bus className="h-3.5 w-3.5" />
                            <span>Transit (€6)</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          /* Tab 2: Activity Passport, Achievements & Cosmetic Wardrobe */
          <div className="space-y-4" data-testid="ow-activity-passport">
            {/* Summary Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-white/12 bg-[#0f1c30] p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Activities Played</div>
                <div className="mt-0.5 text-xl font-black text-white tabular-nums">
                  {activityProgress.totalActivitiesCompleted}
                </div>
              </div>
              <div className="rounded-xl border border-white/12 bg-[#0f1c30] p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Street Goals</div>
                <div className="mt-0.5 text-xl font-black text-emerald-300 tabular-nums">
                  {activityProgress.totalStreetGoals}
                </div>
              </div>
              <div className="rounded-xl border border-white/12 bg-[#0f1c30] p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Activity Earnings</div>
                <div className="mt-0.5 text-xl font-black text-amber-300 tabular-nums">
                  {formatEuroCurrency(activityProgress.totalActivityEarnings)}
                </div>
              </div>
              <div className="rounded-xl border border-white/12 bg-[#0f1c30] p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Achievements</div>
                <div className="mt-0.5 text-xl font-black text-sky-300 tabular-nums">
                  {activityProgress.achievements.length}/{OPEN_WORLD_ACHIEVEMENTS.length}
                </div>
              </div>
            </div>

            {/* Unlockable Streetwear & Cosmetic Wardrobe */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wider text-amber-200">
                  <Shirt className="h-4 w-4" />
                  <span>Unlockable Streetwear Outfits</span>
                </h4>
                {activityProgress.equippedCosmeticId && onEquipCosmetic && (
                  <button
                    type="button"
                    onClick={() => onEquipCosmetic(null)}
                    className="text-xs font-bold text-slate-300 hover:text-white underline cursor-pointer"
                  >
                    Wear Club Kit
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {OPEN_WORLD_COSMETIC_REWARDS.map((cos) => {
                  const unlocked = activityProgress.unlockedCosmeticIds.includes(cos.id);
                  const equipped = activityProgress.equippedCosmeticId === cos.id;
                  return (
                    <div
                      key={cos.id}
                      className={`rounded-xl border p-3 flex flex-col justify-between gap-2 ${
                        equipped
                          ? 'border-emerald-400 bg-emerald-500/15'
                          : unlocked
                            ? 'border-white/20 bg-[#102038]'
                            : 'border-white/10 bg-[#0b1526]/70 opacity-75'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div
                          className="h-9 w-9 rounded-lg border border-white/25 shrink-0 flex items-center justify-center"
                          style={{
                            background: `linear-gradient(135deg, ${cos.shirtColor} 55%, ${cos.accentColor} 55%)`,
                          }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">{cos.name}</div>
                          <div className="text-[11px] text-slate-400 leading-snug mt-0.5">
                            {cos.unlockRequirementLabel}
                          </div>
                        </div>
                      </div>
                      {unlocked && onEquipCosmetic ? (
                        <button
                          type="button"
                          onClick={() => onEquipCosmetic(equipped ? null : cos.id)}
                          className={`min-h-[34px] rounded-lg px-3 text-xs font-extrabold cursor-pointer ${
                            equipped
                              ? 'bg-emerald-600 text-white'
                              : 'bg-sky-600 text-white hover:bg-sky-500'
                          }`}
                        >
                          {equipped ? 'Equipped' : 'Equip Outfit'}
                        </button>
                      ) : (
                        <span className="text-[11px] font-bold text-slate-400">
                          {unlocked ? 'Unlocked' : 'Locked'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* All 13 City Activities Progress & GPS Quick Pin */}
            <div className="space-y-2">
              <h4 className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wider text-sky-200">
                <Trophy className="h-4 w-4" />
                <span>All 13 Playable City Activities</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {ALL_OPEN_WORLD_ACTIVITY_IDS.map((actId) => {
                  const def = OPEN_WORLD_ACTIVITIES[actId];
                  const rec = activityProgress.records[actId];
                  const matchingPin = allPins.find((p) => p.activities.includes(actId));
                  return (
                    <div
                      key={actId}
                      className="rounded-xl border border-white/12 bg-[#0f1c30] p-3 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-white truncate">{def.title}</span>
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: def.accentColor }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {map.districts[def.district].customName} · {def.estimatedTimeLabel}
                        </div>
                        <div className="mt-1.5 text-[11px] text-slate-300 tabular-nums">
                          Plays: {rec?.plays ?? 0} · Wins: {rec?.wins ?? 0} · Best: {rec?.bestScore ?? 0} {def.scoreUnit}
                        </div>
                      </div>
                      {matchingPin && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectWaypoint({
                              id: matchingPin.id,
                              label: def.shortTitle,
                              x: matchingPin.x,
                              y: matchingPin.y,
                              district: matchingPin.district,
                              category: def.category,
                              activityId: actId,
                            });
                            onClose();
                          }}
                          className="min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                        >
                          <Play className="h-3 w-3" />
                          <span>Guide Me Here</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Achievements Grid */}
            <div className="space-y-2">
              <h4 className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wider text-emerald-200">
                <Award className="h-4 w-4" />
                <span>Open World Achievements</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {OPEN_WORLD_ACHIEVEMENTS.map((ach) => {
                  const done = activityProgress.achievements.includes(ach.id);
                  return (
                    <div
                      key={ach.id}
                      className={`rounded-xl border p-2.5 ${
                        done
                          ? 'border-emerald-400/50 bg-emerald-500/12'
                          : 'border-white/10 bg-[#0b1526]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-extrabold text-white">{ach.title}</span>
                        {done && <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{ach.description}</div>
                      <div className="text-[10px] font-bold text-amber-300 mt-1">
                        Bonus: +{formatEuroCurrency(ach.bonusCash)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5 text-emerald-300" />
            <span>
              {save.openWorld?.security.bodyguardActive
                ? 'Personal Bodyguard Escort Active'
                : 'Tap any pin to set a live GPS waypoint · All 13 activities playable offline'}
            </span>
          </span>
          <span>Press M to toggle map · WASD / Joystick to explore</span>
        </div>
      </div>
    </div>
  );
};

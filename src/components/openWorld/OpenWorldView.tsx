import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudSun,
  DoorOpen,
  Map as MapIcon,
  Moon,
  Music,
  Navigation,
  Shield,
  SlidersHorizontal,
  Smartphone,
  ArrowUpRight,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { findOfflineClubById } from '../../data/football/offlineDb';
import { computeJoystickOutput, mergeMovementInput } from '../../game/joystick';
import { useSharedMusicPlayer } from '../../game/musicPlayer';
import { MusicPlayerOverlay } from '../MusicPlayerOverlay';
import {
  advanceWorldClock,
  buildInteriorScene,
  buildOpenWorldCityMap,
  computeFameProfile,
  computeMatchAtmosphere,
  computeParkedVehicleObbs,
  createInitialWorldNpcs,
  cycleTimeOfDay,
  cycleWeatherKind,
  equipOpenWorldCosmeticInSave,
  evaluatePotentialSecurityEncounter,
  fastTravelDistrictInSave,
  findNearestCityInteraction,
  findNearestInteriorInteraction,
  formatWorldClockTime,
  getActivitiesForZoneInteractiveId,
  getCosmeticRewardById,
  getDefaultMinuteForTimeOfDay,
  getDistrictAtPoint,
  getLifeSimFromSave,
  getNeedStatusLevel,
  getTimeOfDayFromMinute,
  isPositionBlockedInCity,
  isPositionBlockedInInterior,
  normalizeActivityProgress,
  normalizeOpenWorldState,
  OpenWorldTrafficAudioController,
  performEverydayCityServiceInSave,
  performSleepAction,
  PLAYER_NEEDS_META,
  realSecondsToGameMinutes,
  recordOpenWorldActivityResultInSave,
  renderOpenWorldCityFrame,
  renderOpenWorldInteriorFrame,
  resolveCityThemeForCareer,
  resolveDailyScheduleContext,
  resolveParentScheduleSlot,
  resolvePlayerVehicleCollision,
  stepInteriorNpcs,
  stepOpenWorldPlayerMovement,
  stepWorldNpcs,
  stepWorldTraffic,
  type ActivityCompletionPayload,
  type InteriorSceneSpec,
  type OpenWorldActivityId,
  type OpenWorldDistrictId,
  type OpenWorldGraphicsQuality,
  type OpenWorldInteractionTarget,
  type OpenWorldMapWaypoint,
  type OpenWorldTimeOfDay,
  type OpenWorldWeatherKind,
  type SleepDurationHours,
  type WellnessKind,
  type WorldNpc,
  type WorldTrafficVehicle,
} from '../../game/openWorld';
import {
  applyOpenWorldMutationAndPersist,
  formatEuroCurrency,
  getCurrentCareerCalendarDay,
  getLifestyleCatalogItem,
  performOpenWorldFatigueActivity,
  type PlayerCareerSave,
} from '../../game/playerCareer';
import {
  getEffectiveCanvasDpr,
  useGraphicsSettings,
  type GraphicsSettings,
} from '../../game/graphicsSettings';
import { GraphicsSettingsPanel } from '../menu/GraphicsSettingsPanel';
import { resolveCareerDayWeather } from '../../game/weather';
import { CityMapModal } from './CityMapModal';
import { LocationInteractionModal, type LocationPanelMode } from './LocationInteractionModal';
import { ActivityHostModal } from './minigames/ActivityHostModal';
import { WellnessActivityOverlay } from './minigames/WellnessActivityOverlay';

interface OpenWorldViewProps {
  save: PlayerCareerSave;
  onUpdateSave: (nextSave: PlayerCareerSave) => void;
  onOpenPhone: () => void;
  onExitOpenWorld: () => void;
  onLaunchTraining: () => void;
  onPlayMatch: () => void;
  onOpenDashboardTab: (tab: 'overview' | 'club' | 'life' | 'lifestyle' | 'finance' | 'calendar') => void;
  phoneOpen: boolean;
}

export const OpenWorldView: React.FC<OpenWorldViewProps> = ({
  save,
  onUpdateSave,
  onOpenPhone,
  onExitOpenWorld,
  onLaunchTraining,
  onPlayMatch,
  onOpenDashboardTab,
  phoneOpen,
}) => {
  const club = useMemo(
    () => (save.clubId ? findOfflineClubById(save.clubId) ?? null : null),
    [save.clubId]
  );
  const ownedLifestyleIds = useMemo(
    () => (save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId),
    [save.life?.lifestyle.ownedItems]
  );
  const owState = useMemo(
    () => normalizeOpenWorldState(save.openWorld, save.leagueId, club, ownedLifestyleIds),
    [save.openWorld, save.leagueId, club, ownedLifestyleIds]
  );
  const theme = useMemo(
    () => resolveCityThemeForCareer(save.leagueId, club),
    [save.leagueId, club]
  );
  const map = useMemo(() => buildOpenWorldCityMap(theme, club), [theme, club]);
  const parkedObbs = useMemo(() => computeParkedVehicleObbs(map), [map]);
  const fame = useMemo(() => computeFameProfile(save), [save]);
  const matchAtmosphere = useMemo(() => computeMatchAtmosphere(save), [save]);
  const todayInfo = useMemo(() => getCurrentCareerCalendarDay(save), [save]);
  const careerWeekNum = save.calendar?.currentWeekNumber ?? 1;
  const careerDayIdx = save.calendar?.activeDayIndex ?? 0;
  const seasonalWeatherKind: OpenWorldWeatherKind = useMemo(() => {
    const resolved = resolveCareerDayWeather(careerWeekNum, careerDayIdx);
    if (resolved.condition === 'snowy') return 'snow';
    if (resolved.condition === 'rainy') return 'rain';
    return 'clear';
  }, [careerWeekNum, careerDayIdx]);

  // Persistent mutable simulation refs (decoupled from 60Hz React state!)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const saveRef = useRef<PlayerCareerSave>(save);
  saveRef.current = save;
  const mapRef = useRef(map);
  mapRef.current = map;
  const parkedObbsRef = useRef(parkedObbs);
  parkedObbsRef.current = parkedObbs;
  const fameRef = useRef(fame);
  fameRef.current = fame;
  const matchAtmosphereRef = useRef(matchAtmosphere);
  matchAtmosphereRef.current = matchAtmosphere;
  const audioCtrlRef = useRef<OpenWorldTrafficAudioController | null>(null);
  const [musicOpen, setMusicOpen] = useState(false);
  const music = useSharedMusicPlayer();

  const playerRef = useRef({
    x: owState.playerX,
    y: owState.playerY,
    vx: 0,
    vy: 0,
    facingAngle: owState.facingAngle,
    walkPhase: 0,
    speedRatio: 0,
    exteriorX: owState.playerX,
    exteriorY: owState.playerY,
  });
  const cameraRef = useRef({ x: owState.playerX, y: owState.playerY, zoom: 1.05 });
  const npcsRef = useRef<WorldNpc[]>(
    createInitialWorldNpcs(map, fame, club, owState.security.bodyguardActive, matchAtmosphere)
  );
  const vehiclesRef = useRef<WorldTrafficVehicle[]>(
    map.trafficLanes.map((v) => ({ ...v }))
  );
  const activeInteriorRef = useRef<InteriorSceneSpec | null>(null);
  const timeOfDayRef = useRef<OpenWorldTimeOfDay>(owState.timeOfDay);
  const weatherRef = useRef<OpenWorldWeatherKind>(seasonalWeatherKind);
  const { settings: gfxSettings } = useGraphicsSettings();
  const gfxSettingsRef = useRef<GraphicsSettings>(gfxSettings);
  gfxSettingsRef.current = gfxSettings;
  const derivedOwQuality: OpenWorldGraphicsQuality =
    gfxSettings.preset === 'low' ? 'lite' : gfxSettings.preset === 'medium' ? 'balanced' : 'high';
  const graphicsQualityRef = useRef<OpenWorldGraphicsQuality>(derivedOwQuality);
  graphicsQualityRef.current = derivedOwQuality;
  const simTimeRef = useRef<number>(0);

  // Unified keyboard + virtual joystick refs
  const keysRef = useRef<Set<string>>(new Set());
  const joyVecRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const sprintTouchRef = useRef<boolean>(false);
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);

  // Discrete throttled UI state
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprintUiActive, setSprintUiActive] = useState<boolean>(false);
  const [currentDistrict, setCurrentDistrict] = useState<OpenWorldDistrictId>(
    owState.currentDistrict
  );
  const [activeInterior, setActiveInterior] = useState<InteriorSceneSpec | null>(null);
  const [activeTarget, setActiveTarget] = useState<OpenWorldInteractionTarget | null>(null);
  const lifeSim = useMemo(() => getLifeSimFromSave(save), [save]);
  const [activePanel, setActivePanel] = useState<LocationPanelMode | null>(null);
  const [activeActivity, setActiveActivity] = useState<{
    activityId: OpenWorldActivityId;
    hostNpcName?: string;
  } | null>(null);
  const [activeWellness, setActiveWellness] = useState<WellnessKind | null>(null);
  const activeWellnessRef = useRef<WellnessKind | null>(null);
  activeWellnessRef.current = activeWellness;
  const [activeWaypoint, setActiveWaypoint] = useState<OpenWorldMapWaypoint | null>(null);
  const activeWaypointRef = useRef<OpenWorldMapWaypoint | null>(null);
  activeWaypointRef.current = activeWaypoint;
  const activeActivityRef = useRef<typeof activeActivity>(null);
  activeActivityRef.current = activeActivity;
  const [showMap, setShowMap] = useState<boolean>(false);
  const [showGraphicsModal, setShowGraphicsModal] = useState<boolean>(false);
  const [needsExpanded, setNeedsExpanded] = useState<boolean>(false);
  const [sleepOverlay, setSleepOverlay] = useState<{ title: string; subtitle: string } | null>(null);
  const [timeOfDay, setTimeOfDay] = useState<OpenWorldTimeOfDay>(
    getTimeOfDayFromMinute(lifeSim.clock.minuteOfDay)
  );
  const [clockLabel, setClockLabel] = useState<string>(
    formatWorldClockTime(lifeSim.clock.minuteOfDay)
  );
  const [weather, setWeather] = useState<OpenWorldWeatherKind>(seasonalWeatherKind);
  const [audioMuted, setAudioMuted] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [hudCoords, setHudCoords] = useState<{ x: number; y: number }>({
    x: Math.round(owState.playerX),
    y: Math.round(owState.playerY),
  });
  const toastTimerRef = useRef<number | null>(null);
  const sleepTimerRef = useRef<number | null>(null);
  const encounterTriggeredDistrictRef = useRef<string | null>(null);
  const onUpdateSaveRef = useRef(onUpdateSave);
  onUpdateSaveRef.current = onUpdateSave;
  // Clock & movement pause cleanly whenever a mini-game, modal, map, or sleep overlay is active
  const clockPausedRef = useRef<boolean>(false);
  clockPausedRef.current = Boolean(
    activePanel || activeActivity || activeWellness || showMap || showGraphicsModal || sleepOverlay
  );
  const movementLockedRef = useRef<boolean>(false);
  movementLockedRef.current = Boolean(
    activePanel ||
      activeActivity ||
      activeWellness ||
      showMap ||
      showGraphicsModal ||
      phoneOpen ||
      sleepOverlay
  );
  const clockGameMinAccumRef = useRef<number>(0);
  const lastInteriorHourRef = useRef<number>(Math.floor(lifeSim.clock.minuteOfDay / 60));

  // Subtle offline Web Audio traffic & Pelican crossing audio lifecycle
  useEffect(() => {
    const ctrl = new OpenWorldTrafficAudioController();
    audioCtrlRef.current = ctrl;
    const unlock = () => ctrl.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      ctrl.dispose();
      audioCtrlRef.current = null;
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 4200);
  }, []);

  // Sync Open World weather whenever the career calendar date changes
  useEffect(() => {
    weatherRef.current = seasonalWeatherKind;
    setWeather(seasonalWeatherKind);
  }, [seasonalWeatherKind]);

  // Re-sync NPCs when bodyguard state, real matchday status, or city changes
  useEffect(() => {
    npcsRef.current = createInitialWorldNpcs(
      map,
      fame,
      club,
      owState.security.bodyguardActive,
      matchAtmosphere
    );
    vehiclesRef.current = map.trafficLanes.map((v) => ({ ...v }));
  }, [map, fame.tier, club, owState.security.bodyguardActive, matchAtmosphere.isMatchday, matchAtmosphere.lastMatchOutcome]);

  // Persist current player location into offline PlayerCareerSave cleanly
  const commitPositionToSave = useCallback(
    (extra?: Partial<PlayerCareerSave['openWorld']>) => {
      const p = playerRef.current;
      const dist = getDistrictAtPoint(mapRef.current, p.exteriorX, p.exteriorY);
      const next = applyOpenWorldMutationAndPersist(saveRef.current, (s) => {
        const prevOw = normalizeOpenWorldState(
          s.openWorld,
          s.leagueId,
          club,
          (s.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId)
        );
        return {
          ...s,
          openWorld: {
            ...prevOw,
            currentDistrict: dist,
            playerX: Number(p.exteriorX.toFixed(2)),
            playerY: Number(p.exteriorY.toFixed(2)),
            facingAngle: Number(p.facingAngle.toFixed(2)),
            timeOfDay: timeOfDayRef.current,
            weather: weatherRef.current,
            visitedDistrictIds: Array.from(new Set([...prevOw.visitedDistrictIds, dist])),
            ...extra,
          },
        };
      });
      onUpdateSave(next);
    },
    [club, onUpdateSave]
  );

  // Sync HUD clock & timeOfDay whenever save's authoritative Master World Clock changes
  useEffect(() => {
    const tod = getTimeOfDayFromMinute(lifeSim.clock.minuteOfDay);
    timeOfDayRef.current = tod;
    setTimeOfDay(tod);
    setClockLabel(formatWorldClockTime(lifeSim.clock.minuteOfDay));

    // Refresh Family Home interior parent placements when hour or household changes
    const curInt = activeInteriorRef.current;
    if (curInt && curInt.id === 'apartment') {
      const hr = Math.floor(lifeSim.clock.minuteOfDay / 60);
      if (hr !== lastInteriorHourRef.current) {
        lastInteriorHourRef.current = hr;
        const ownedRes = owState.activeResidenceId
          ? getLifestyleCatalogItem(owState.activeResidenceId)?.name
          : undefined;
        const refreshed = buildInteriorScene('apartment', {
          cityName: theme.cityName,
          clubName: club?.name ?? 'Club',
          clubPrimary: club?.homeKit.jersey ?? club?.badge.primary ?? '#1d4ed8',
          clubAccent: club?.homeKit.accent ?? club?.badge.accent ?? '#facc15',
          ownedLifestyleIds,
          hasHomeSecurity: owState.security.ownedUpgrades.length > 0,
          residenceTitle: ownedRes,
          lifeSim,
        });
        activeInteriorRef.current = refreshed;
        setActiveInterior(refreshed);
      }
    }
  }, [
    club,
    lifeSim,
    owState.activeResidenceId,
    owState.security.ownedUpgrades.length,
    ownedLifestyleIds,
    theme.cityName,
  ]);

  const handleSleepRoutine = useCallback(
    (hours: SleepDurationHours) => {
      setActivePanel(null);
      setSleepOverlay({
        title: hours === 1 ? 'Taking a Power Nap...' : `Sleeping ${hours} Hours...`,
        subtitle: 'Restoring Energy, Comfort & Match Recovery Readiness',
      });
      const res = performSleepAction(saveRef.current, hours);
      const persisted = applyOpenWorldMutationAndPersist(res.save, (s) => s);
      saveRef.current = persisted;
      onUpdateSave(persisted);
      lastInteriorHourRef.current = -1; // Force parent schedules to refresh on wake

      if (sleepTimerRef.current !== null) window.clearTimeout(sleepTimerRef.current);
      sleepTimerRef.current = window.setTimeout(() => {
        setSleepOverlay(null);
        showToast(res.summaryMessage);
      }, 950);
    },
    [onUpdateSave, showToast]
  );

  const handleSaveUpdateFromModal = useCallback(
    (nextSave: PlayerCareerSave, message?: string) => {
      const persisted = applyOpenWorldMutationAndPersist(nextSave, (s) => s);
      saveRef.current = persisted;
      onUpdateSave(persisted);
      if (message) showToast(message);
    },
    [onUpdateSave, showToast]
  );

  const handleEnterInterior = useCallback(
    (buildingId: string) => {
      const b = mapRef.current.buildings.find((item) => item.id === buildingId);
      if (!b || !b.interiorId) return;
      const ownedRes = owState.activeResidenceId
        ? getLifestyleCatalogItem(owState.activeResidenceId)?.name
        : undefined;
      const currentLife = getLifeSimFromSave(saveRef.current);
      lastInteriorHourRef.current = Math.floor(currentLife.clock.minuteOfDay / 60);
      const interiorSpec = buildInteriorScene(b.interiorId, {
        cityName: theme.cityName,
        clubName: club?.name ?? 'Club',
        clubPrimary: club?.homeKit.jersey ?? club?.badge.primary ?? '#1d4ed8',
        clubAccent: club?.homeKit.accent ?? club?.badge.accent ?? '#facc15',
        ownedLifestyleIds,
        hasHomeSecurity: owState.security.ownedUpgrades.length > 0,
        residenceTitle: b.interiorId === 'apartment' ? ownedRes ?? b.name : b.name,
        lifeSim: currentLife,
      });

      // Preserve exact exterior coordinates so exiting returns player to the exact doorway
      playerRef.current.exteriorX = b.entrance.x;
      playerRef.current.exteriorY = b.entrance.y;
      playerRef.current.x = interiorSpec.spawnX;
      playerRef.current.y = interiorSpec.spawnY;
      playerRef.current.vx = 0;
      playerRef.current.vy = 0;
      cameraRef.current.x = interiorSpec.width * 0.5;
      cameraRef.current.y = interiorSpec.depth * 0.5;
      activeInteriorRef.current = interiorSpec;
      setActiveInterior(interiorSpec);
      setActiveTarget(null);
      showToast(`Entered ${interiorSpec.title}`);

      const visited = Array.from(new Set([...owState.visitedBuildingIds, b.id]));
      commitPositionToSave({
        activeInteriorId: interiorSpec.id,
        activeInteriorBuildingId: b.id,
        visitedBuildingIds: visited,
      });
    },
    [
      club,
      commitPositionToSave,
      owState.activeResidenceId,
      owState.security.ownedUpgrades.length,
      owState.visitedBuildingIds,
      ownedLifestyleIds,
      showToast,
      theme.cityName,
    ]
  );

  const handleExitInterior = useCallback(() => {
    const p = playerRef.current;
    activeInteriorRef.current = null;
    setActiveInterior(null);
    p.x = p.exteriorX;
    p.y = p.exteriorY;
    p.vx = 0;
    p.vy = 0;
    cameraRef.current.x = p.x;
    cameraRef.current.y = p.y;
    setActiveTarget(null);
    showToast(`Stepped back out into ${mapRef.current.districts[currentDistrict].customName}.`);
    commitPositionToSave({
      activeInteriorId: null,
      activeInteriorBuildingId: null,
    });
  }, [commitPositionToSave, currentDistrict, showToast]);

  const handleLaunchActivity = useCallback(
    (activityId: OpenWorldActivityId, hostNpcName?: string) => {
      keysRef.current.clear();
      joyVecRef.current = { x: 0, y: 0 };
      sprintTouchRef.current = false;
      setKnobOffset({ x: 0, y: 0 });
      setSprintUiActive(false);
      setActivePanel(null);
      setShowMap(false);
      setActiveActivity({ activityId, hostNpcName });
    },
    []
  );

  const handleCompleteActivity = useCallback(
    (payload: ActivityCompletionPayload) => {
      const res = recordOpenWorldActivityResultInSave(saveRef.current, payload);
      handleSaveUpdateFromModal(res.save, res.message);
      return {
        payload,
        reward: res.reward,
        newAchievements: res.newAchievements,
        newCosmetics: res.newCosmetics,
      };
    },
    [handleSaveUpdateFromModal]
  );

  const handleEquipCosmetic = useCallback(
    (cosmeticId: string | null) => {
      const nextSave = equipOpenWorldCosmeticInSave(saveRef.current, cosmeticId);
      const equipped = getCosmeticRewardById(cosmeticId);
      handleSaveUpdateFromModal(
        nextSave,
        equipped ? `Equipped ${equipped.name}!` : 'Switched back to Club Kit.'
      );
    },
    [handleSaveUpdateFromModal]
  );

  const handleTriggerInteract = useCallback(() => {
    if (activePanel || activeActivity || activeWellness || showMap || phoneOpen) return;
    const p = playerRef.current;
    const target = activeInteriorRef.current
      ? findNearestInteriorInteraction(activeInteriorRef.current, p.x, p.y)
      : findNearestCityInteraction(mapRef.current, npcsRef.current, p.x, p.y);
    if (!target) return;

    if (target.kind === 'interior_exit') {
      handleExitInterior();
      return;
    }
    if (target.kind === 'crossing' && target.crossingId) {
      const crossing = mapRef.current.crossings.find((c) => c.id === target.crossingId);
      if (crossing) {
        crossing.buttonRequestedAt = simTimeRef.current;
        showToast('Crossing button pressed — traffic slowing for safe green signal.');
      }
      return;
    }
    // Interior board-game & arcade stations (e.g., Parkside Games Lounge) launch directly
    if (target.kind === 'interior_prop' || target.kind === 'interior_npc') {
      const indoorKey = target.kind === 'interior_npc' ? target.interiorNpcActionId : target.id;
      if (indoorKey === 'play_snakes_ladders') {
        handleLaunchActivity('snakes_ladders', target.kind === 'interior_npc' ? target.title : undefined);
        return;
      }
      if (indoorKey === 'play_chess') {
        handleLaunchActivity('chess', target.kind === 'interior_npc' ? target.title : undefined);
        return;
      }
      if (indoorKey === 'play_table_football') {
        handleLaunchActivity('table_football', target.kind === 'interior_npc' ? target.title : undefined);
        return;
      }
    }
    // Activity Host NPCs launch their briefing modal directly (Start / Leave)
    if (target.kind === 'npc' && target.npc?.inviteActivityId) {
      handleLaunchActivity(target.npc.inviteActivityId, target.npc.name);
      return;
    }
    // Single-activity outdoor zones launch directly into the activity briefing
    if (target.kind === 'zone') {
      const acts = Array.from(
        new Set([
          ...(target.activityId ? [target.activityId] : []),
          ...getActivitiesForZoneInteractiveId(target.zone?.interactiveId),
        ])
      );
      if (acts.length === 1) {
        handleLaunchActivity(acts[0]);
        return;
      }
    }
    setActivePanel({ kind: 'target', target });
  }, [activeActivity, activePanel, activeWellness, handleExitInterior, handleLaunchActivity, phoneOpen, showMap, showToast]);

  const handleFastTravel = useCallback(
    (districtId: OpenWorldDistrictId, mode: 'bus' | 'taxi' | 'owned_car') => {
      const res = fastTravelDistrictInSave(saveRef.current, mapRef.current, districtId, mode);
      handleSaveUpdateFromModal(res.save, res.message);
      if (res.travelled && res.save.openWorld) {
        activeInteriorRef.current = null;
        setActiveInterior(null);
        playerRef.current.x = res.save.openWorld.playerX;
        playerRef.current.y = res.save.openWorld.playerY;
        playerRef.current.exteriorX = res.save.openWorld.playerX;
        playerRef.current.exteriorY = res.save.openWorld.playerY;
        playerRef.current.vx = 0;
        playerRef.current.vy = 0;
        cameraRef.current.x = res.save.openWorld.playerX;
        cameraRef.current.y = res.save.openWorld.playerY;
        setCurrentDistrict(districtId);
        setActiveTarget(null);
        setShowMap(false);
      }
    },
    [handleSaveUpdateFromModal]
  );

  // Sync keyboard listeners cleanly (clear on blur/visibilitychange so keys never stick)
  const triggerInteractRef = useRef(handleTriggerInteract);
  triggerInteractRef.current = handleTriggerInteract;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const code = e.code;
      if (activeActivityRef.current) {
        if (code === 'Escape') {
          setActiveActivity(null);
        }
        return;
      }
      if (activeWellnessRef.current) {
        if (code === 'Escape') {
          setActiveWellness(null);
        }
        return;
      }

      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ShiftLeft' ||
        code === 'ShiftRight'
      ) {
        keysRef.current.add(code);
        return;
      }

      if (code === 'KeyE' || code === 'Enter' || code === 'Space') {
        if (!activePanel && !showMap && !phoneOpen) {
          e.preventDefault();
          triggerInteractRef.current();
        }
      } else if (code === 'KeyM' && !phoneOpen && !activePanel) {
        setShowMap((prev) => !prev);
      } else if (code === 'KeyP' && !activePanel && !showMap) {
        onOpenPhone();
      } else if (code === 'Escape') {
        if (showGraphicsModal) setShowGraphicsModal(false);
        else if (activePanel) setActivePanel(null);
        else if (showMap) setShowMap(false);
        else if (activeInteriorRef.current) handleExitInterior();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const clearKeys = () => {
      keysRef.current.clear();
      joyVecRef.current = { x: 0, y: 0 };
      sprintTouchRef.current = false;
      setKnobOffset({ x: 0, y: 0 });
      setSprintUiActive(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', clearKeys);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', clearKeys);
    };
  }, [activePanel, handleExitInterior, onOpenPhone, phoneOpen, showGraphicsModal, showMap]);

  // Decoupled 60fps Canvas Simulation & Isometric Render Loop (mounted once)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();
    let hudSyncAccum = 0;
    let lastDistId: OpenWorldDistrictId = owState.currentDistrict;
    let lastTargetId = '__init__';

    let lastAppliedDpr = 0;

    const resize = () => {
      const dpr = getEffectiveCanvasDpr(gfxSettingsRef.current);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      if (
        lastAppliedDpr !== dpr ||
        canvas.width !== Math.floor(w * dpr) ||
        canvas.height !== Math.floor(h * dpr)
      ) {
        lastAppliedDpr = dpr;
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const frame = (ts: number) => {
      const rawDt = (ts - lastTs) / 1000;
      lastTs = ts;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      simTimeRef.current += dt;

      // Keep canvas DPR synced immediately whenever user changes Graphics Settings
      const liveDpr = getEffectiveCanvasDpr(gfxSettingsRef.current);
      if (liveDpr !== lastAppliedDpr) resize();

      const rect = canvas.getBoundingClientRect();
      const vw = Math.max(300, rect.width);
      const vh = Math.max(240, rect.height);

      // Compute unified analog joystick + WASD/Arrow movement input
      const keys = keysRef.current;
      let kx = 0;
      let ky = 0;
      if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) ky += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) ky -= 1;

      const sprintHeld =
        sprintTouchRef.current || keys.has('ShiftLeft') || keys.has('ShiftRight');

      const merged = mergeMovementInput(joyVecRef.current.x, joyVecRef.current.y, kx, ky);
      const p = playerRef.current;
      const interior = activeInteriorRef.current;
      const curMap = mapRef.current;

      const moveRes = stepOpenWorldPlayerMovement({
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        facingAngle: p.facingAngle,
        inputScreenX: movementLockedRef.current ? 0 : merged.moveX,
        inputScreenY: movementLockedRef.current ? 0 : merged.moveY,
        sprintHeld: movementLockedRef.current ? false : sprintHeld,
        dt,
        speedMultiplier: interior ? 0.68 : 1.0,
        isBlocked: (nx, ny) =>
          interior
            ? isPositionBlockedInInterior(interior, nx, ny)
            : isPositionBlockedInCity(curMap, nx, ny),
      });

      p.x = moveRes.x;
      p.y = moveRes.y;
      p.vx = moveRes.vx;
      p.vy = moveRes.vy;
      p.facingAngle = moveRes.facingAngle;
      const instSpeed = Math.hypot(moveRes.vx, moveRes.vy);
      const targetRatio = Math.min(1.35, instSpeed / 9.2);
      const ratioBlend = 1 - Math.exp(-12 * dt);
      p.speedRatio += (targetRatio - p.speedRatio) * ratioBlend;
      if (p.speedRatio < 0.025 && moveRes.distanceMoved <= 0.001) {
        p.speedRatio = 0;
      }
      if (moveRes.distanceMoved > 0.001) {
        // Match stride cycle frequency to actual ground velocity so feet never ice-skate
        p.walkPhase = (p.walkPhase + moveRes.distanceMoved * 2.45) % (Math.PI * 2);
      } else if (p.speedRatio > 0.02) {
        // Smoothly settle stride back toward neutral stance without abrupt pose snapping
        const nearestNeutral = Math.round(p.walkPhase / Math.PI) * Math.PI;
        p.walkPhase += (nearestNeutral - p.walkPhase) * Math.min(1, dt * 11);
      }

      if (!interior && !activeActivityRef.current) {
        stepWorldNpcs(
          npcsRef.current,
          curMap,
          p.x,
          p.y,
          fameRef.current,
          dt,
          simTimeRef.current,
          vehiclesRef.current
        );
        const audioTelemetry = stepWorldTraffic(
          vehiclesRef.current,
          simTimeRef.current,
          dt,
          {
            map: curMap,
            playerX: p.x,
            playerY: p.y,
            npcs: npcsRef.current,
            timeOfDay: timeOfDayRef.current,
            matchAtmosphere: matchAtmosphereRef.current,
            parkedObbs: parkedObbsRef.current,
          }
        );
        // Smooth circle-vs-OBB pushout so walking player NEVER clips through moving or parked cars
        const vehCollision = resolvePlayerVehicleCollision(
          p.x,
          p.y,
          0.65,
          vehiclesRef.current,
          parkedObbsRef.current
        );
        if (vehCollision.collided && !isPositionBlockedInCity(curMap, vehCollision.x, vehCollision.y, 0.55)) {
          p.x = vehCollision.x;
          p.y = vehCollision.y;
        }
        p.exteriorX = p.x;
        p.exteriorY = p.y;
        audioCtrlRef.current?.update(
          audioTelemetry,
          simTimeRef.current,
          curMap.trafficRules.crossingStyle === 'uk_pelican_zebra'
        );
      } else if (interior && !activeActivityRef.current) {
        stepInteriorNpcs(interior, getLifeSimFromSave(saveRef.current), dt, simTimeRef.current);
      }

      // Smooth damped camera tracking with safe world bounds
      const cam = cameraRef.current;
      const camTargetX = interior ? interior.width * 0.5 + (p.x - interior.width * 0.5) * 0.35 : p.x;
      const camTargetY = interior ? interior.depth * 0.5 + (p.y - interior.depth * 0.5) * 0.35 : p.y;
      const camBlend = 1 - Math.exp(-7.5 * dt);
      cam.x += (camTargetX - cam.x) * camBlend;
      cam.y += (camTargetY - cam.y) * camBlend;

      const nearest = interior
        ? findNearestInteriorInteraction(interior, p.x, p.y)
        : findNearestCityInteraction(curMap, npcsRef.current, p.x, p.y);

      const curSave = saveRef.current;
      const curClub = curSave.clubId ? findOfflineClubById(curSave.clubId) : null;
      const equippedCosmetic = getCosmeticRewardById(
        curSave.openWorld?.activityProgress?.equippedCosmeticId
      );
      const playerSpriteInfo = {
        x: p.x,
        y: p.y,
        walkPhase: p.walkPhase,
        isMoving: p.speedRatio > 0.04,
        speedRatio: p.speedRatio,
        facingAngle: p.facingAngle,
        name: curSave.player.fullName.split(' ')[0] || 'Player',
        skinTone: curSave.player.skinTone || '#e2b48b',
        hairColor: curSave.player.hairColor || '#1c1917',
        shirtColor:
          equippedCosmetic?.shirtColor ??
          curClub?.homeKit.jersey ??
          curClub?.badge.primary ??
          '#2563eb',
        accentColor:
          equippedCosmetic?.accentColor ??
          curClub?.homeKit.accent ??
          curClub?.badge.accent ??
          '#facc15',
      };

      const isoCam = {
        x: cam.x,
        y: cam.y,
        zoom: interior ? Math.min(1.55, Math.max(0.95, vw / 820)) : cam.zoom * (vw < 540 ? 0.84 : 1),
        viewportW: vw,
        viewportH: vh,
      };

      if (interior) {
        renderOpenWorldInteriorFrame({
          ctx,
          interior,
          cam: isoCam,
          player: playerSpriteInfo,
          activeTarget: nearest,
          simTimeSec: simTimeRef.current,
        });
      } else {
        const wpNow = activeWaypointRef.current;
        renderOpenWorldCityFrame({
          ctx,
          map: curMap,
          cam: isoCam,
          player: playerSpriteInfo,
          npcs: npcsRef.current,
          vehicles: vehiclesRef.current,
          timeOfDay: timeOfDayRef.current,
          weather: weatherRef.current,
          simTimeSec: simTimeRef.current,
          activeTarget: nearest,
          graphicsQuality: graphicsQualityRef.current,
          graphicsSettings: gfxSettingsRef.current,
          matchAtmosphere: matchAtmosphereRef.current,
          waypoint: wpNow ? { x: wpNow.x, y: wpNow.y, label: wpNow.label } : null,
        });
      }

      // Single Authoritative Master World Clock: 1 in-game minute = 2 real-world seconds
      if (!clockPausedRef.current && !document.hidden) {
        clockGameMinAccumRef.current += realSecondsToGameMinutes(dt);
        if (clockGameMinAccumRef.current >= 1.0) {
          const wholeMins = Math.floor(clockGameMinAccumRef.current);
          clockGameMinAccumRef.current -= wholeMins;
          const isSprintingNow = !movementLockedRef.current && sprintHeld && moveRes.distanceMoved > 0.002;
          const clockRes = advanceWorldClock(saveRef.current, wholeMins, {
            mode: isSprintingNow ? 'sprinting' : 'awake',
          });
          saveRef.current = clockRes.save;
          onUpdateSaveRef.current(clockRes.save);
          if (clockRes.calendarMessages.length > 0) {
            showToast(clockRes.calendarMessages[0]);
          } else if (clockRes.lowNeedAlerts.length > 0) {
            showToast(clockRes.lowNeedAlerts[0]);
          }
        }
      }

      // Throttled discrete HUD updates (~6 Hz, only re-rendering React when values change)
      hudSyncAccum += dt;
      const nextTargetId = nearest ? `${nearest.kind}:${nearest.id}` : '';
      if (hudSyncAccum >= 0.16 || nextTargetId !== lastTargetId) {
        hudSyncAccum = 0;
        if (nextTargetId !== lastTargetId) {
          lastTargetId = nextTargetId;
          setActiveTarget(nearest);
        }
        const rx = Math.round(p.x);
        const ry = Math.round(p.y);
        setHudCoords((prev) => (prev.x === rx && prev.y === ry ? prev : { x: rx, y: ry }));

        if (!interior) {
          // Auto-clear GPS waypoint once the player arrives within 6m
          const wpNow = activeWaypointRef.current;
          if (wpNow && Math.hypot(wpNow.x - p.x, wpNow.y - p.y) <= 6.0) {
            activeWaypointRef.current = null;
            setActiveWaypoint(null);
            showToast(`Arrived at ${wpNow.label}!`);
          }

          const distNow = getDistrictAtPoint(curMap, p.x, p.y);
          if (distNow !== lastDistId) {
            lastDistId = distNow;
            setCurrentDistrict(distNow);
            showToast(`Entered ${curMap.districts[distNow].customName}`);

            // High-fame safe security check when entering busy districts
            if (encounterTriggeredDistrictRef.current !== distNow) {
              const enc = evaluatePotentialSecurityEncounter(saveRef.current, distNow);
              if (enc) {
                encounterTriggeredDistrictRef.current = distNow;
                setActivePanel({ kind: 'security_encounter', encounter: enc });
              }
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [owState.currentDistrict, showToast]);

  // Virtual Joystick pointer handlers reusing src/game/joystick.ts
  const sampleJoy = useCallback((clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const out = computeJoystickOutput({
      clientX,
      clientY,
      centerX: rect.left + rect.width * 0.5,
      centerY: rect.top + rect.height * 0.5,
      maxRadiusPx: Math.max(24, rect.width * 0.38),
      knobMaxPx: Math.max(24, rect.width * 0.38),
      rotated: false,
    });
    joyVecRef.current = { x: out.x, y: out.y };
    setKnobOffset({ x: out.knobX, y: out.knobY });
  }, []);

  const resetJoy = useCallback(() => {
    joyPointerIdRef.current = null;
    joyVecRef.current = { x: 0, y: 0 };
    setKnobOffset({ x: 0, y: 0 });
  }, []);

  const handleToggleTime = () => {
    const next = cycleTimeOfDay(timeOfDay);
    const nextMin = getDefaultMinuteForTimeOfDay(next);
    timeOfDayRef.current = next;
    setTimeOfDay(next);
    setClockLabel(formatWorldClockTime(nextMin));
    const curLife = getLifeSimFromSave(saveRef.current);
    commitPositionToSave({
      timeOfDay: next,
      lifeSim: {
        ...curLife,
        clock: {
          ...curLife.clock,
          minuteOfDay: nextMin,
        },
      },
    });
  };

  const handleToggleWeather = () => {
    const next = cycleWeatherKind(weather);
    weatherRef.current = next;
    setWeather(next);
    commitPositionToSave({ weather: next });
  };

  const handleOpenGraphics = () => {
    setShowGraphicsModal(true);
  };

  const handleZoom = (delta: number) => {
    cameraRef.current.zoom = Math.max(0.75, Math.min(1.5, cameraRef.current.zoom + delta));
  };

  const handleExitWorld = () => {
    commitPositionToSave();
    onExitOpenWorld();
  };

  const activeDistrictMeta = map.districts[currentDistrict];
  const dailySchedule = resolveDailyScheduleContext(save, lifeSim.clock.minuteOfDay);
  const dayLabel = todayInfo?.day
    ? `${todayInfo.day.dayName.slice(0, 3)} · ${todayInfo.day.dateLabel}`
    : `Season ${save.seasonLabel}`;
  const activeCosmetic = getCosmeticRewardById(
    save.openWorld?.activityProgress?.equippedCosmeticId
  );
  const activeKitPrimary =
    activeCosmetic?.shirtColor ?? club?.homeKit.jersey ?? club?.badge.primary ?? '#0284c7';
  const activeKitAccent =
    activeCosmetic?.accentColor ?? club?.homeKit.accent ?? club?.badge.accent ?? '#f8fafc';

  return (
    <div
      data-testid="open-world-view"
      data-city={theme.cityId}
      data-drive-side={map.trafficRules.driveSide}
      data-district={currentDistrict}
      data-interior={activeInterior?.id ?? 'exterior'}
      data-time-of-day={timeOfDay}
      data-weather={weather}
      data-quality={gfxSettings.preset}
      data-player-pos={`${hudCoords.x},${hudCoords.y}`}
      className="fixed inset-0 z-40 overflow-hidden bg-[#0b1324] select-none"
    >
      {/* Full-Bleed 2.5D Isometric Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="open-world-canvas"
        className="block h-full w-full touch-none"
      />

      {/* Pointer-Pass-Through HUD Layer (Zero backdrop-blur over live canvas) */}
      <div className="pointer-events-none fixed inset-0 flex flex-col justify-between p-3 sm:p-4">
        {/* Top Row: Left District/Status Cluster + Right Compact Action Cluster */}
        <div className="flex items-start justify-between gap-2">
          {/* Top-Left City, Live Master World Clock & Collapsible Needs HUD */}
          <div className="pointer-events-auto flex flex-col gap-1.5 max-w-[56vw] sm:max-w-sm">
            <div
              data-testid="ow-hud-location"
              className="rounded-xl border border-white/18 bg-[#0b1526]/92 px-3 py-2 sm:px-3.5 sm:py-2.5 text-white shadow-lg"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-base sm:text-xl font-extrabold tracking-wide leading-none truncate">
                  {activeInterior ? activeInterior.title : activeDistrictMeta.customName}
                </span>
                <span
                  data-testid="ow-world-clock"
                  className="inline-flex items-center gap-1 rounded-md border border-sky-400/35 bg-sky-500/15 px-1.5 py-0.5 font-clock text-[11px] sm:text-xs font-extrabold text-sky-200 tabular-nums shrink-0"
                >
                  <Clock className="h-3 w-3 text-sky-300" />
                  {clockLabel}
                </span>
              </div>
              <div className="mt-1 text-[10px] sm:text-[11px] font-medium text-slate-300 truncate">
                {theme.cityName}, {theme.country} · {dayLabel} ·{' '}
                <span className="capitalize">{timeOfDay}</span> ·{' '}
                <span className="capitalize">{weather}</span>
              </div>
              <div className="mt-1 sm:mt-1.5 flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-0.5 text-[10px] sm:text-[11px] font-clock tabular-nums text-slate-200">
                <span className="text-emerald-300 font-bold">
                  {formatEuroCurrency(save.economy?.walletBalance ?? 0)}
                </span>
                <span>FIT {save.development.fitness}%</span>
                <span>FAT {save.development.fatigue}%</span>
                <span className="text-amber-300">{fame.label}</span>
              </div>
              <div className="mt-1 text-[10px] text-sky-200/85 truncate">
                {dailySchedule.routineCue}
              </div>
            </div>

            {/* Collapsible Player Needs HUD (Non-intrusive, Touch-Friendly) */}
            <div
              data-testid="ow-needs-hud"
              className="rounded-xl border border-white/15 bg-[#0b1526]/90 px-2.5 py-1.5 text-white shadow-lg"
            >
              <button
                type="button"
                data-testid="ow-needs-toggle-btn"
                onClick={() => setNeedsExpanded((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="grid grid-cols-6 gap-1.5 flex-1">
                  {PLAYER_NEEDS_META.map((meta) => {
                    const val = Math.round(lifeSim.needs[meta.key]);
                    const lvl = getNeedStatusLevel(val);
                    const barColor =
                      lvl === 'low'
                        ? 'bg-rose-500'
                        : lvl === 'medium'
                          ? 'bg-amber-400'
                          : 'bg-emerald-400';
                    return (
                      <div key={meta.key} className="flex flex-col gap-0.5">
                        <span className="text-[8px] font-bold tracking-wider text-slate-300 text-center">
                          {meta.shortLabel}
                        </span>
                        <div className="h-1.5 w-full rounded-full bg-white/12 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${val}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                {needsExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                )}
              </button>

              {needsExpanded && (
                <div className="mt-2 pt-2 border-t border-white/10 space-y-1.5">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                    {PLAYER_NEEDS_META.map((meta) => {
                      const val = Math.round(lifeSim.needs[meta.key]);
                      const lvl = getNeedStatusLevel(val);
                      const textColor =
                        lvl === 'low'
                          ? 'text-rose-300'
                          : lvl === 'medium'
                            ? 'text-amber-200'
                            : 'text-emerald-300';
                      const barColor =
                        lvl === 'low'
                          ? 'bg-rose-500'
                          : lvl === 'medium'
                            ? 'bg-amber-400'
                            : 'bg-emerald-400';
                      return (
                        <div key={meta.key} className="space-y-0.5">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-semibold text-slate-200">{meta.label}</span>
                            <span className={`font-clock font-bold tabular-nums ${textColor}`}>
                              {val}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-white/12 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${val}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {lifeSim.household.livingWithParents && (
                    <div className="pt-1.5 border-t border-white/10 text-[10px] text-slate-300 space-y-0.5">
                      <div className="font-bold uppercase tracking-wider text-sky-300">
                        Family Home · Parents
                      </div>
                      {lifeSim.household.parents.map((p) => {
                        const slot = resolveParentScheduleSlot(p, lifeSim.clock.minuteOfDay);
                        return (
                          <div key={p.id} className="truncate">
                            <span className="font-semibold text-white">
                              {p.role === 'mother' ? 'Mum' : 'Dad'}:
                            </span>{' '}
                            {slot.isAtHome ? `Home · ${slot.activityLabel}` : slot.activityLabel}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Top-Right Utility Controls */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1 sm:gap-1.5 max-w-[44vw] sm:max-w-none">
            {activeInterior && (
              <button
                type="button"
                data-testid="ow-hud-exit-interior-btn"
                onClick={handleExitInterior}
                className="min-h-[38px] sm:min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-[#0d2440]/95 px-2.5 sm:px-3 text-xs font-extrabold text-sky-200 hover:bg-[#133259] cursor-pointer"
              >
                <DoorOpen className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Exit Street</span>
              </button>
            )}

            <button
              type="button"
              data-testid="ow-hud-map-btn"
              aria-label="Open City Map"
              onClick={() => setShowMap(true)}
              className="min-h-[38px] min-w-[38px] sm:min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-[#0b1526]/92 px-2 sm:px-3 text-xs font-extrabold text-white hover:bg-[#152847] cursor-pointer"
            >
              <MapIcon className="h-4 w-4 text-amber-300 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">Map [M]</span>
            </button>

            <button
              type="button"
              data-testid="ow-hud-security-btn"
              aria-label="Fame and Security"
              onClick={() => setActivePanel({ kind: 'security_hub' })}
              className="min-h-[38px] min-w-[38px] sm:min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-[#0b1526]/92 px-2 sm:px-3 text-xs font-extrabold text-white hover:bg-[#152847] cursor-pointer"
            >
              <Shield className="h-4 w-4 text-emerald-300 shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">Security</span>
            </button>

            <button
              type="button"
              data-testid="ow-hud-time-btn"
              aria-label="Cycle Time of Day"
              onClick={handleToggleTime}
              className="min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] inline-flex items-center justify-center rounded-xl border border-white/20 bg-[#0b1526]/92 px-2 sm:px-2.5 text-xs font-bold text-slate-200 hover:bg-[#152847] cursor-pointer"
              title={`Time: ${timeOfDay}`}
            >
              {timeOfDay === 'night' ? (
                <Moon className="h-4 w-4 text-sky-300" />
              ) : timeOfDay === 'evening' ? (
                <Sunset className="h-4 w-4 text-orange-300" />
              ) : timeOfDay === 'morning' ? (
                <Sunrise className="h-4 w-4 text-amber-200" />
              ) : (
                <Sun className="h-4 w-4 text-amber-300" />
              )}
            </button>

            {!activeInterior && (
              <>
                <button
                  type="button"
                  data-testid="ow-hud-weather-btn"
                  aria-label="Cycle Weather"
                  onClick={handleToggleWeather}
                  className="min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] inline-flex items-center justify-center rounded-xl border border-white/20 bg-[#0b1526]/92 px-2 sm:px-2.5 text-xs font-bold text-slate-200 hover:bg-[#152847] cursor-pointer"
                  title={`Weather: ${weather}`}
                >
                  {weather === 'snow' ? (
                    <CloudSnow className="h-4 w-4 text-cyan-200" />
                  ) : weather === 'rain' ? (
                    <CloudRain className="h-4 w-4 text-sky-300" />
                  ) : weather === 'overcast' ? (
                    <Cloud className="h-4 w-4 text-slate-300" />
                  ) : (
                    <CloudSun className="h-4 w-4 text-sky-200" />
                  )}
                </button>

                <button
                  type="button"
                  data-testid="ow-hud-quality-btn"
                  aria-label="Open Graphics Settings"
                  onClick={handleOpenGraphics}
                  className="inline-flex min-h-[38px] sm:min-h-[42px] items-center justify-center gap-1 rounded-xl border border-emerald-400/35 bg-[#0b1526]/92 px-2.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-100 hover:bg-[#152847] cursor-pointer"
                  title={`Graphics preset: ${gfxSettings.preset.toUpperCase()}`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                  <span>
                    {gfxSettings.preset === 'medium'
                      ? 'Med'
                      : gfxSettings.preset.toUpperCase()}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="ow-hud-audio-btn"
                  aria-label={audioMuted ? 'Unmute Ambient Traffic Audio' : 'Mute Ambient Traffic Audio'}
                  onClick={() => {
                    const nextMuted = audioCtrlRef.current?.toggleMute() ?? !audioMuted;
                    setAudioMuted(nextMuted);
                  }}
                  className="min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] inline-flex items-center justify-center rounded-xl border border-white/20 bg-[#0b1526]/92 px-2 text-slate-200 hover:bg-[#152847] cursor-pointer"
                  title={audioMuted ? 'Ambient traffic audio muted' : 'Ambient traffic audio on'}
                >
                  {audioMuted ? (
                    <VolumeX className="h-4 w-4 text-slate-400" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-sky-300" />
                  )}
                </button>
              </>
            )}

            {!activeInterior && (
              <div className="hidden sm:flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Zoom In"
                  onClick={() => handleZoom(0.15)}
                  className="min-h-[42px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-white/20 bg-[#0b1526]/92 text-slate-200 hover:bg-[#152847] cursor-pointer"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Zoom Out"
                  onClick={() => handleZoom(-0.15)}
                  className="min-h-[42px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-white/20 bg-[#0b1526]/92 text-slate-200 hover:bg-[#152847] cursor-pointer"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              data-testid="ow-hud-music-btn"
              aria-label={musicOpen ? 'Close Music Player' : 'Open Music Player'}
              onClick={() => setMusicOpen((v) => !v)}
              title={`Music: ${music.currentTrack.title}`}
              className={`min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] inline-flex items-center justify-center rounded-xl border px-2 cursor-pointer ${
                musicOpen
                  ? 'border-emerald-300 bg-emerald-500/85 text-[#052010]'
                  : music.isPlaying
                    ? 'border-emerald-400/50 bg-[#0b1526]/92 text-emerald-300 hover:bg-[#152847]'
                    : 'border-white/20 bg-[#0b1526]/92 text-slate-200 hover:bg-[#152847]'
              }`}
            >
              <Music className="h-4 w-4" />
            </button>

            <button
              type="button"
              data-testid="ow-hud-phone-btn"
              aria-label="Open Smartphone"
              onClick={onOpenPhone}
              className="min-h-[38px] min-w-[38px] sm:min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/50 bg-[#0c213d]/95 px-2 sm:px-3 text-xs font-extrabold text-sky-200 hover:bg-[#14345e] cursor-pointer"
            >
              <Smartphone className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">Phone [P]</span>
            </button>

            <button
              type="button"
              data-testid="ow-hud-back-hub-btn"
              onClick={handleExitWorld}
              className="min-h-[38px] sm:min-h-[42px] inline-flex items-center gap-1 sm:gap-1.5 rounded-xl border border-white/25 bg-[#162844]/95 px-2.5 sm:px-3 text-xs font-extrabold text-white hover:bg-[#1e375e] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="sm:hidden whitespace-nowrap">Hub</span>
              <span className="hidden sm:inline whitespace-nowrap">Career Hub</span>
            </button>
          </div>
        </div>

        {/* Active GPS Waypoint Compass Banner */}
        {activeWaypoint && !activeInterior && !activeActivity && (
          (() => {
            const dx = activeWaypoint.x - hudCoords.x;
            const dy = activeWaypoint.y - hudCoords.y;
            const distM = Math.max(1, Math.round(Math.hypot(dx, dy)));
            // Convert world (dx, dy) into isometric screen direction angle
            const isoDx = dx - dy;
            const isoDy = (dx + dy) * 0.5;
            const deg = Math.round((Math.atan2(isoDy, isoDx) * 180) / Math.PI) + 90;
            return (
              <div
                data-testid="ow-gps-waypoint-bar"
                className="pointer-events-auto fixed top-[64px] sm:top-[68px] left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-2 rounded-xl border border-amber-400/60 bg-[#0b1526]/92 px-3 py-1.5 text-xs font-extrabold text-amber-200 shadow-lg"
              >
                <Navigation
                  className="h-4 w-4 text-amber-400 shrink-0 transition-transform"
                  style={{ transform: `rotate(${deg}deg)` }}
                />
                <span className="truncate max-w-[160px] sm:max-w-[240px]">{activeWaypoint.label}</span>
                <span className="font-clock text-white tabular-nums">{distM}m</span>
                <button
                  type="button"
                  aria-label="Clear GPS waypoint"
                  onClick={() => setActiveWaypoint(null)}
                  className="ml-1 rounded-md p-0.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })()
        )}

        {/* Transient Toast Notification (top-center, above modals so messages are never hidden) */}
        {toastMsg && (
          <div
            data-testid="ow-toast-banner"
            className="pointer-events-none fixed top-[106px] sm:top-[108px] left-1/2 -translate-x-1/2 z-[90] rounded-xl border border-emerald-400/50 bg-[#0b1b29]/95 px-4 py-2 text-xs font-bold text-emerald-200 shadow-lg max-w-[90vw] sm:max-w-md text-center"
          >
            {toastMsg}
          </div>
        )}

        {/* Bottom Controls Stack: Mobile-safe floating prompt above joystick + bottom controls */}
        <div className="flex flex-col gap-2">
          {/* Mobile Contextual Prompt (full-width centered above joystick so it never truncates) */}
          {activeTarget && !activePanel && !showMap && (
            <div className="flex sm:hidden justify-center">
              <button
                type="button"
                data-testid="ow-interact-prompt-btn-mobile"
                onClick={handleTriggerInteract}
                className="pointer-events-auto min-h-[44px] max-w-[92vw] inline-flex items-center gap-2 rounded-xl border-2 border-sky-300 bg-[#0b233e]/95 px-4 py-2 text-xs font-extrabold text-white shadow-xl cursor-pointer"
              >
                <ArrowUpRight className="h-4 w-4 text-sky-300 shrink-0" />
                <span className="truncate">{activeTarget.actionLabel}</span>
              </button>
            </div>
          )}

          {/* Bottom Controls Row: Analog Virtual Joystick + Desktop Prompt + Sprint/Action */}
          <div className="flex items-end justify-between gap-3">
            {/* Bottom-Left Analog Virtual Joystick (Touch + Mouse drag supported) */}
            <div
              ref={joyBaseRef}
              data-testid="ow-virtual-joystick"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                joyPointerIdRef.current = e.pointerId;
                sampleJoy(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (joyPointerIdRef.current !== e.pointerId) return;
                sampleJoy(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                if (joyPointerIdRef.current === e.pointerId) resetJoy();
              }}
              onPointerCancel={resetJoy}
              className="pointer-events-auto relative h-28 w-28 sm:h-32 sm:w-32 rounded-full border-2 border-white/25 bg-[#0b1526]/75 shadow-lg touch-none flex items-center justify-center shrink-0"
              aria-label="Movement Joystick"
            >
              <div className="h-10 w-10 rounded-full border border-white/15 bg-white/5" />
              <div
                className="absolute h-12 w-12 rounded-full border-2 border-sky-300 bg-sky-500/80 shadow-md"
                style={{
                  transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
                }}
              />
            </div>

            {/* Center Contextual Interaction Prompt (Desktop / Tablet) */}
            <div className="hidden sm:flex flex-col items-center gap-1.5 flex-1 min-w-0">
              {activeTarget && !activePanel && !showMap && (
                <button
                  type="button"
                  data-testid="ow-interact-prompt-btn"
                  onClick={handleTriggerInteract}
                  className="pointer-events-auto min-h-[46px] max-w-full inline-flex items-center gap-2 rounded-xl border-2 border-sky-300 bg-[#0b233e]/95 px-4 py-2 text-sm font-extrabold text-white shadow-xl hover:bg-[#11345c] cursor-pointer"
                >
                  <ArrowUpRight className="h-4 w-4 text-sky-300 shrink-0" />
                  <span className="truncate">{activeTarget.actionLabel}</span>
                  <span className="hidden sm:inline text-[11px] font-clock text-sky-200">[E]</span>
                </button>
              )}
              <div className="hidden md:block text-[11px] font-medium text-white/80 drop-shadow">
                WASD / Arrows Move · Shift Sprint · E Interact · M Map · P Phone
              </div>
            </div>

          {/* Bottom-Right Sprint & Action Buttons */}
          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="ow-sprint-btn"
              onPointerDown={() => {
                sprintTouchRef.current = true;
                setSprintUiActive(true);
              }}
              onPointerUp={() => {
                sprintTouchRef.current = false;
                setSprintUiActive(false);
              }}
              onPointerLeave={() => {
                sprintTouchRef.current = false;
                setSprintUiActive(false);
              }}
              className={`h-14 w-14 sm:h-16 sm:w-16 rounded-full border-2 text-xs font-extrabold uppercase tracking-wider shadow-lg touch-none cursor-pointer ${
                sprintUiActive
                  ? 'border-amber-300 bg-amber-500 text-slate-950'
                  : 'border-white/30 bg-[#0b1526]/85 text-white'
              }`}
            >
              Sprint
            </button>

            <button
              type="button"
              data-testid="ow-action-btn"
              disabled={!activeTarget}
              onClick={handleTriggerInteract}
              className={`h-16 w-16 sm:h-[70px] sm:w-[70px] rounded-full border-2 text-xs font-extrabold uppercase tracking-wider shadow-lg cursor-pointer ${
                activeTarget
                  ? 'border-sky-300 bg-sky-600 text-white hover:bg-sky-500'
                  : 'border-white/15 bg-[#0b1526]/65 text-slate-400 cursor-not-allowed'
              }`}
            >
              Action
            </button>
          </div>
          </div>
        </div>
      </div>

      {/* Interactive Location / NPC / Interior / Security Modal */}
      {activePanel && (
        <LocationInteractionModal
          save={save}
          map={map}
          panel={activePanel}
          onUpdateSave={handleSaveUpdateFromModal}
          onSleep={handleSleepRoutine}
          onClose={() => setActivePanel(null)}
          onEnterInterior={handleEnterInterior}
          onExitInterior={handleExitInterior}
          onLaunchTraining={() => {
            commitPositionToSave();
            onExitOpenWorld();
            onLaunchTraining();
          }}
          onPlayMatch={() => {
            commitPositionToSave();
            onExitOpenWorld();
            onPlayMatch();
          }}
          onOpenDashboardTab={(tab) => {
            commitPositionToSave();
            onExitOpenWorld();
            onOpenDashboardTab(tab);
          }}
          onLaunchActivity={handleLaunchActivity}
          onLaunchWellness={(kind) => {
            setActivePanel(null);
            setActiveWellness(kind);
          }}
          onMarkNpcFulfilled={(npcId) => {
            const npc = npcsRef.current.find((n) => n.id === npcId);
            if (npc) {
              npc.requestFulfilled = true;
              npc.speechBubble = 'Thanks a lot!!';
              npc.speechTimer = 3.0;
            }
          }}
        />
      )}

      {/* Playable Open-World Mini-Game & Street Football Host Modal */}
      {activeActivity && (
        <ActivityHostModal
          activityId={activeActivity.activityId}
          hostNpcName={activeActivity.hostNpcName}
          playerName={save.player.fullName}
          playerOverall={save.player.overall}
          playerSkinTone={save.player.skinTone}
          playerHairColor={save.player.hairColor}
          kitPrimary={activeKitPrimary}
          kitAccent={activeKitAccent}
          previousRecord={
            normalizeActivityProgress(save.openWorld?.activityProgress).records[
              activeActivity.activityId
            ]
          }
          onCompleteActivity={handleCompleteActivity}
          onClose={() => setActiveActivity(null)}
        />
      )}

      {/* Animated Aquatic Centre Recovery Swim & Relaxed Park & Lake Walk */}
      {activeWellness && (
        <WellnessActivityOverlay
          kind={activeWellness}
          playerName={save.player.fullName}
          playerSkinTone={save.player.skinTone}
          playerHairColor={save.player.hairColor}
          timeOfDay={timeOfDay}
          walletBalance={save.economy?.walletBalance ?? 0}
          canClaimRewardToday={(() => {
            const week = save.calendar?.currentWeekNumber ?? 1;
            const day = save.calendar?.activeDayIndex ?? 0;
            const absDay = Math.max(1, (week - 1) * 7 + day + 1);
            if (activeWellness === 'swim_recovery') {
              return save.openWorld?.lastActivityDayByKey?.service_swim_recovery !== absDay;
            }
            return true;
          })()}
          onComplete={({ kind, photoTaken }) => {
            const currentSave = saveRef.current;
            if (kind === 'swim_recovery') {
              const res = performEverydayCityServiceInSave(currentSave, 'swim_recovery');
              handleSaveUpdateFromModal(res.save, res.message);
            } else {
              const walkRes = performOpenWorldFatigueActivity(currentSave, 'relaxed_walk');
              let nextSave = walkRes.save;
              let msg = walkRes.message;
              if (photoTaken) {
                const photoRes = performEverydayCityServiceInSave(nextSave, 'scenic_photo');
                if (photoRes.executed) {
                  nextSave = photoRes.save;
                  msg = `${walkRes.message} Scenic lakeside photo saved to Gallery!`;
                }
              }
              handleSaveUpdateFromModal(nextSave, msg);
            }
            setActiveWellness(null);
          }}
          onClose={() => setActiveWellness(null)}
        />
      )}

      {/* Unified Football Blitz Graphics & Display Settings Modal */}
      {showGraphicsModal && (
        <div
          data-testid="ow-graphics-modal"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/88 backdrop-blur-md p-3 sm:p-5 overflow-y-auto"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-slate-700/90 bg-slate-900/95 shadow-2xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/70">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-emerald-300" />
                <h2 className="text-sm sm:text-base font-black uppercase tracking-wide text-white">
                  Graphics & Display Settings
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGraphicsModal(false)}
                className="min-h-[40px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Done</span>
              </button>
            </div>
            <div className="p-4 max-h-[80vh] overflow-y-auto">
              <GraphicsSettingsPanel />
            </div>
          </div>
        </div>
      )}

      {/* Clean Sleep & Wake Transition Overlay */}
      {sleepOverlay && (
        <div
          data-testid="ow-sleep-transition"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#040914]/92 px-6 text-center text-white"
        >
          <Moon className="h-10 w-10 text-sky-300 mb-3 animate-pulse" />
          <div className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide">
            {sleepOverlay.title}
          </div>
          <div className="mt-1.5 text-xs sm:text-sm text-slate-300 max-w-sm">
            {sleepOverlay.subtitle}
          </div>
        </div>
      )}

      {/* Interactive 5-District City Overview, GPS Waypoint & Activity Passport Map */}
      {showMap && (
        <CityMapModal
          save={save}
          map={map}
          playerX={playerRef.current.exteriorX}
          playerY={playerRef.current.exteriorY}
          activeWaypoint={activeWaypoint}
          onSelectWaypoint={(wp) => {
            setActiveWaypoint(wp);
            if (wp) showToast(`GPS Waypoint set: ${wp.label}`);
          }}
          onFastTravel={handleFastTravel}
          onEquipCosmetic={handleEquipCosmetic}
          onClose={() => setShowMap(false)}
        />
      )}

      {/* Compact Shared Music Player Overlay (Open World & Interiors) */}
      <MusicPlayerOverlay
        open={musicOpen}
        onClose={() => setMusicOpen(false)}
        contextLabel="City Audio"
      />
    </div>
  );
};

import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IntroVideoOverlay } from './components/IntroVideoOverlay';
import { MainMenu } from './components/menu/MainMenu';
import type { MenuModalKind } from './components/menu/MenuModals';
import type { TouchControlCallbacks } from './components/MobileControls';
import type { PlayerCareerPostMatchReport } from './components/menu/PlayerCareerPostMatch';
import type {
  CareerMatchLaunchPayload,
  UnplayedMatchdayPayload,
} from './components/menu/PlayerCareerPreMatch';
import type { ClubMeta, ResolvedTeamLineup } from './data/football/types';
import { soundEngine } from './game/audio';
import { musicPlayer } from './game/musicPlayer';
import {
  DEFAULT_EUROPEAN_EXHIBITION_CONFIG,
  DEFAULT_EXHIBITION_CONFIG,
  applyMatchResultToStats,
  clearCareerStats,
  loadCareerStats,
  normalizeCareerDifficulty,
  resolveExhibitionTeams,
  saveCareerStats,
  type CareerDifficultyLevel,
  type CareerStatsRecord,
  type ExhibitionConfig,
} from './game/clubs';
import {
  GOAL_CELEBRATION_CATALOG,
  loadPreferredCelebration,
  normalizeCelebrationPreference,
  savePreferredCelebration,
  type GoalCelebrationId,
  type GoalCelebrationPreference,
} from './game/celebrations';
import {
  cancelQueuedExhibitionSubstitution,
  createMatchState,
  extractHudSnapshot,
  queueExhibitionSubstitution,
  restartGoalReplay,
  saveActiveGoalHighlight,
  setGoalReplaySpeed,
  setMatchPreferredCelebration,
  skipGoalCelebration,
  skipGoalReplay,
  startExtraTimeFirstHalf,
  startExtraTimeSecondHalf,
  startNewMatch,
  startSecondHalf,
  stepMatch,
  toggleGoalReplayPause,
  triggerGoalCelebration,
} from './game/engine';
import { mergeMovementInput } from './game/joystick';
import {
  getStageDimensions,
  shouldAutoRotateInGame,
  tryLockLandscapeOrientation,
  tryUnlockOrientation,
} from './game/orientation';
import type {
  CareerPositionCode,
  InitialContractAcceptedTerms,
  InternationalCompetitionId,
  PlayerCareerDraft,
  PlayerCareerSave,
} from './game/playerCareer';
import type { PositionCompetitionAnalysis } from './game/playerCareerClub';
import { getEffectiveCanvasDpr, graphicsSettingsStore } from './game/graphicsSettings';
import { disposeRendererCaches, renderMatchFrame } from './game/renderer';
import {
  buildMatchWeatherInitOptionsForCareer,
  buildMatchWeatherInitOptionsForExhibition,
  isValidWeatherCondition,
  type WeatherCondition,
} from './game/weather';
import {
  loadPlayIntroPreference,
  savePlayIntroPreference,
  shouldPlayIntroOnLaunch,
} from './game/introVideo';
import type {
  AppScreen,
  HudSnapshot,
  InputState,
  MatchState,
  PenaltyDiveChoice,
  SwipeDirection,
} from './game/types';

const MatchOverlays = lazy(() =>
  import('./components/MatchOverlays').then((m) => ({ default: m.MatchOverlays }))
);
const MiniMapAndBars = lazy(() =>
  import('./components/MiniMapAndBars').then((m) => ({ default: m.MiniMapAndBars }))
);
const MobileControls = lazy(() =>
  import('./components/MobileControls').then((m) => ({ default: m.MobileControls }))
);
const ScoreboardHUD = lazy(() =>
  import('./components/ScoreboardHUD').then((m) => ({ default: m.ScoreboardHUD }))
);
const ExhibitionSetup = lazy(() =>
  import('./components/menu/ExhibitionSetup').then((m) => ({ default: m.ExhibitionSetup }))
);
const MenuModals = lazy(() =>
  import('./components/menu/MenuModals').then((m) => ({ default: m.MenuModals }))
);
const HighlightsGalleryModal = lazy(() =>
  import('./components/menu/HighlightsGalleryModal').then((m) => ({
    default: m.HighlightsGalleryModal,
  }))
);
const PlayerCareerClubSelect = lazy(() =>
  import('./components/menu/PlayerCareerClubSelect').then((m) => ({
    default: m.PlayerCareerClubSelect,
  }))
);
const PlayerCareerConfirm = lazy(() =>
  import('./components/menu/PlayerCareerConfirm').then((m) => ({ default: m.PlayerCareerConfirm }))
);
const PlayerCareerCreate = lazy(() =>
  import('./components/menu/PlayerCareerCreate').then((m) => ({ default: m.PlayerCareerCreate }))
);
const PlayerCareerDashboard = lazy(() =>
  import('./components/menu/PlayerCareerDashboard').then((m) => ({
    default: m.PlayerCareerDashboard,
  }))
);
const PlayerCareerDifficultySelect = lazy(() =>
  import('./components/menu/PlayerCareerDifficultySelect').then((m) => ({
    default: m.PlayerCareerDifficultySelect,
  }))
);
const PlayerCareerHome = lazy(() =>
  import('./components/menu/PlayerCareerHome').then((m) => ({ default: m.PlayerCareerHome }))
);
const PlayerCareerOverview = lazy(() =>
  import('./components/menu/PlayerCareerOverview').then((m) => ({
    default: m.PlayerCareerOverview,
  }))
);
const PlayerCareerPostMatch = lazy(() =>
  import('./components/menu/PlayerCareerPostMatch').then((m) => ({
    default: m.PlayerCareerPostMatch,
  }))
);
const PlayerCareerPreMatch = lazy(() =>
  import('./components/menu/PlayerCareerPreMatch').then((m) => ({
    default: m.PlayerCareerPreMatch,
  }))
);

type CareerModulesBundle = {
  career: typeof import('./game/playerCareer');
  club: typeof import('./game/playerCareerClub');
  db: typeof import('./data/football/offlineDb');
};

let cachedCareerModules: CareerModulesBundle | null = null;
let careerModulesPromise: Promise<CareerModulesBundle> | null = null;

async function retryDynamicImport<T>(
  loader: () => Promise<T>,
  retries: number = 2
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await loader();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

function loadCareerModules(): Promise<CareerModulesBundle> {
  if (cachedCareerModules) return Promise.resolve(cachedCareerModules);
  if (!careerModulesPromise) {
    careerModulesPromise = Promise.all([
      retryDynamicImport(() => import('./game/playerCareer')),
      retryDynamicImport(() => import('./game/playerCareerClub')),
      retryDynamicImport(() => import('./data/football/offlineDb')),
    ])
      .then(([career, club, db]) => {
        cachedCareerModules = { career, club, db };
        return cachedCareerModules;
      })
      .catch((err) => {
        // Never keep a permanently rejected promise cached across retries
        careerModulesPromise = null;
        throw err;
      });
  }
  return careerModulesPromise;
}

function hasStoredPlayerCareerSave(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return Boolean(window.localStorage.getItem('fb2027_player_career_save_v1'));
  } catch {
    return false;
  }
}

function shouldAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function getInitialWeatherFromUrl(): WeatherCondition | undefined {
  if (typeof window === 'undefined') return undefined;
  const raw = new URLSearchParams(window.location.search).get('weather');
  return isValidWeatherCondition(raw) ? raw : undefined;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const matchRef = useRef<MatchState>(createMatchState(DEFAULT_EXHIBITION_CONFIG.halfDurationSec));

  const [exhibitionConfig, setExhibitionConfig] = useState<ExhibitionConfig>(
    DEFAULT_EUROPEAN_EXHIBITION_CONFIG
  );
  const exhibitionConfigRef = useRef<ExhibitionConfig>(DEFAULT_EUROPEAN_EXHIBITION_CONFIG);
  const activeLineupsRef = useRef<Partial<Record<'blue' | 'red', ResolvedTeamLineup>> | undefined>(
    undefined
  );
  const exhibitionWeatherSeedRef = useRef<number>(0);

  const initialAuto = useMemo(() => shouldAutostart(), []);
  const [playIntroEnabled, setPlayIntroEnabled] = useState<boolean>(() =>
    loadPlayIntroPreference()
  );
  const [preferredCelebration, setPreferredCelebration] = useState<GoalCelebrationPreference>(() =>
    loadPreferredCelebration()
  );
  const preferredCelebrationRef = useRef<GoalCelebrationPreference>(preferredCelebration);
  preferredCelebrationRef.current = preferredCelebration;
  const introPlayedInSessionRef = useRef<boolean>(false);
  const initialScreen: AppScreen = useMemo(() => {
    if (initialAuto) return 'playing';
    return shouldPlayIntroOnLaunch({
      enabled: loadPlayIntroPreference(),
      isAutostart: false,
      alreadyPlayedInSession: false,
    })
      ? 'intro'
      : 'title';
  }, [initialAuto]);
  const [screen, setScreen] = useState<AppScreen>(initialScreen);
  const screenRef = useRef<AppScreen>(initialScreen);
  const [activeModal, setActiveModal] = useState<MenuModalKind>(null);
  const activeModalRef = useRef<MenuModalKind>(null);
  const [highlightsOpen, setHighlightsOpen] = useState<boolean>(false);
  const highlightsOpenRef = useRef<boolean>(false);
  highlightsOpenRef.current = highlightsOpen;
  const [careerStats, setCareerStats] = useState<CareerStatsRecord>(() => loadCareerStats());
  const [playerCareerSave, setPlayerCareerSave] = useState<PlayerCareerSave | null>(null);
  const [hasSavedCareerHint, setHasSavedCareerHint] = useState<boolean>(() =>
    hasStoredPlayerCareerSave()
  );
  const [careerDraft, setCareerDraft] = useState<PlayerCareerDraft | null>(null);
  const [careerDifficulty, setCareerDifficulty] = useState<CareerDifficultyLevel>('normal');
  const [selectedCareerClub, setSelectedCareerClub] = useState<{
    club: ClubMeta;
    analysis: PositionCompetitionAnalysis;
  } | null>(null);
  const [careerHalfDurationSec, setCareerHalfDurationSec] = useState<number>(90);
  const [careerPreMatchMode, setCareerPreMatchMode] = useState<'club' | 'international'>('club');
  const [postMatchReport, setPostMatchReport] = useState<PlayerCareerPostMatchReport | null>(null);
  const activeCareerMatchRef = useRef<{
    club: ClubMeta;
    opponent: ClubMeta;
    saveSnapshot: PlayerCareerSave;
    isInternational?: boolean;
    isEuropean?: boolean;
    europeanCompetitionId?: 'ucl' | 'uel' | 'uecl';
    fixtureIdHint?: string;
    competitionId?: InternationalCompetitionId;
    competitionName?: string;
    stageLabel?: string;
  } | null>(null);
  const matchRecordedRef = useRef<boolean>(false);

  const [muted, setMuted] = useState<boolean>(false);
  const [hud, setHud] = useState<HudSnapshot>(() => extractHudSnapshot(matchRef.current));
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const [autoRotateEnabled, setAutoRotateEnabled] = useState<boolean>(true);
  const resizeCanvasRef = useRef<(() => void) | null>(null);

  const isPortrait = viewportSize.height > viewportSize.width;
  const isRotated = shouldAutoRotateInGame(
    screen,
    viewportSize.width,
    viewportSize.height,
    autoRotateEnabled
  );
  const stage = getStageDimensions(viewportSize.width, viewportSize.height, isRotated);
  const compactHud = stage.height <= 460;

  // Unified input state refs (mutated in place, read every frame without React re-renders)
  const keysRef = useRef<Set<string>>(new Set());
  const touchJoyRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchButtonsRef = useRef<{
    pass: boolean;
    shoot: boolean;
    through: boolean;
    cross: boolean;
    sprint: boolean;
    press: boolean;
    gkPass: boolean;
    gkLob: boolean;
    gkClear: boolean;
    gkThrow: boolean;
    gkKick: boolean;
    gkRush: boolean;
    gkPosition: boolean;
    passTapQueued: boolean;
    shootTapQueued: boolean;
    throughTapQueued: boolean;
    crossTapQueued: boolean;
    gkLobTapQueued: boolean;
    gkClearTapQueued: boolean;
    gkThrowTapQueued: boolean;
    gkKickTapQueued: boolean;
    gkReleaseQueued: boolean;
    gkToggleQueued: boolean;
    gkDiveLeftQueued: boolean;
    gkDiveRightQueued: boolean;
    tackleQueued: boolean;
    standingTackleQueued: boolean;
    slideTackleQueued: boolean;
    teammatePress: boolean;
    shootoutDiveChoice: PenaltyDiveChoice | null;
    switchQueued: boolean;
    skillSwipeQueued: SwipeDirection | null;
    skillSwipeBufferTimer: number;
  }>({
    pass: false,
    shoot: false,
    through: false,
    cross: false,
    sprint: false,
    press: false,
    gkPass: false,
    gkLob: false,
    gkClear: false,
    gkThrow: false,
    gkKick: false,
    gkRush: false,
    gkPosition: false,
    passTapQueued: false,
    shootTapQueued: false,
    throughTapQueued: false,
    crossTapQueued: false,
    gkLobTapQueued: false,
    gkClearTapQueued: false,
    gkThrowTapQueued: false,
    gkKickTapQueued: false,
    gkReleaseQueued: false,
    gkToggleQueued: false,
    gkDiveLeftQueued: false,
    gkDiveRightQueued: false,
    tackleQueued: false,
    standingTackleQueued: false,
    slideTackleQueued: false,
    teammatePress: false,
    shootoutDiveChoice: null,
    switchQueued: false,
    skillSwipeQueued: null,
    skillSwipeBufferTimer: 0,
  });

  const clearAllInputs = useCallback(() => {
    keysRef.current.clear();
    touchJoyRef.current.x = 0;
    touchJoyRef.current.y = 0;
    const tb = touchButtonsRef.current;
    tb.pass = false;
    tb.shoot = false;
    tb.through = false;
    tb.cross = false;
    tb.sprint = false;
    tb.press = false;
    tb.gkPass = false;
    tb.gkLob = false;
    tb.gkClear = false;
    tb.gkThrow = false;
    tb.gkKick = false;
    tb.gkRush = false;
    tb.gkPosition = false;
    tb.passTapQueued = false;
    tb.shootTapQueued = false;
    tb.throughTapQueued = false;
    tb.crossTapQueued = false;
    tb.gkLobTapQueued = false;
    tb.gkClearTapQueued = false;
    tb.gkThrowTapQueued = false;
    tb.gkKickTapQueued = false;
    tb.gkReleaseQueued = false;
    tb.gkToggleQueued = false;
    tb.gkDiveLeftQueued = false;
    tb.gkDiveRightQueued = false;
    tb.tackleQueued = false;
    tb.standingTackleQueued = false;
    tb.slideTackleQueued = false;
    tb.teammatePress = false;
    tb.shootoutDiveChoice = null;
    tb.switchQueued = false;
    tb.skillSwipeQueued = null;
  }, []);

  const syncScreen = useCallback((next: AppScreen) => {
    screenRef.current = next;
    setScreen(next);
    document.body.dataset.state = next;
  }, []);

  const syncModal = useCallback((next: MenuModalKind) => {
    activeModalRef.current = next;
    setActiveModal(next);
  }, []);

  const handleFinishIntro = useCallback(() => {
    if (introPlayedInSessionRef.current && screenRef.current !== 'intro') return;
    introPlayedInSessionRef.current = true;
    syncScreen('title');
  }, [syncScreen]);

  const handleTogglePlayIntro = useCallback(() => {
    setPlayIntroEnabled((prev) => {
      const next = !prev;
      savePlayIntroPreference(next);
      return next;
    });
  }, []);

  const handleOpenExhibitionSetup = useCallback(() => {
    soundEngine.unlock();
    syncModal(null);
    if (cachedCareerModules?.db) {
      cachedCareerModules.db.applyOfflinePyramidAssignments(null);
    }
    syncScreen('exhibition_setup');
  }, [syncModal, syncScreen]);

  const handleOpenPlayerCareerHome = useCallback(() => {
    soundEngine.unlock();
    syncModal(null);
    void loadCareerModules()
      .then(({ career }) => {
        const loaded = career.loadPlayerCareerSave();
        setPlayerCareerSave(loaded);
        setHasSavedCareerHint(loaded !== null);
        syncScreen('player_career_home');
      })
      .catch((err) => {
        console.error('Failed to load Player Career modules:', err);
      });
  }, [syncModal, syncScreen]);

  const handleStartNewPlayerCareer = useCallback(() => {
    soundEngine.unlock();
    syncModal(null);
    setCareerDraft(null);
    setCareerDifficulty('normal');
    setSelectedCareerClub(null);
    setPostMatchReport(null);
    void loadCareerModules()
      .then(({ db }) => {
        db.applyOfflinePyramidAssignments(null);
        syncScreen('player_career_difficulty');
      })
      .catch((err) => {
        console.error('Failed to load Player Career modules:', err);
      });
  }, [syncModal, syncScreen]);

  const handleContinuePlayerCareer = useCallback(() => {
    soundEngine.unlock();
    syncModal(null);
    void loadCareerModules()
      .then(({ career, db }) => {
        const loaded = career.loadPlayerCareerSave();
        setPlayerCareerSave(loaded);
        setHasSavedCareerHint(loaded !== null);
        if (!loaded) return;
        if (
          (loaded.clubId && db.findOfflineClubById(loaded.clubId)) ||
          loaded.economy?.isFreeAgent ||
          (loaded.clubStints?.length ?? 0) > 0
        ) {
          syncScreen('player_career_dashboard');
          return;
        }
        // Legacy Phase 1 save without a club: preserve player details and send straight to Club Selection
        const p = loaded.player;
        const pos = p.primaryPosition as CareerPositionCode;
        setCareerDraft({
          firstName: p.firstName ?? p.shortName,
          lastName: p.lastName ?? p.fullName,
          nationality: p.nationality,
          age: p.age,
          primaryPosition: pos,
          secondaryPosition: (p.secondaryPositions[0] as CareerPositionCode | undefined) ?? null,
          preferredFoot: p.preferredFoot === 'Left' ? 'Left' : 'Right',
          heightCm: p.heightCm ?? 180,
          archetype: p.archetype ?? career.getDefaultArchetypeForPosition(pos),
          skinTone: p.skinTone ?? career.CAREER_SKIN_TONES[1].hex,
          hairColor: p.hairColor ?? career.CAREER_HAIR_COLORS[0].hex,
        });
        syncScreen('player_career_club_select');
      })
      .catch((err) => {
        console.error('Failed to load Player Career modules:', err);
      });
  }, [syncModal, syncScreen]);

  const handleCompletePlayerCreation = useCallback(
    (draft: PlayerCareerDraft) => {
      soundEngine.unlock();
      setCareerDraft(draft);
      syncScreen('player_career_club_select');
    },
    [syncScreen]
  );

  const handleSelectCareerClub = useCallback(
    (club: ClubMeta, analysis: PositionCompetitionAnalysis) => {
      soundEngine.unlock();
      setSelectedCareerClub({ club, analysis });
      syncScreen('player_career_confirm');
    },
    [syncScreen]
  );

  const handleConfirmCareerDifficulty = useCallback(
    (difficulty: CareerDifficultyLevel) => {
      soundEngine.unlock();
      setCareerDifficulty(difficulty);
      syncScreen('player_career_create');
    },
    [syncScreen]
  );

  const handleConfirmCareer = useCallback(
    (
      acceptedClub?: ClubMeta,
      acceptedAnalysis?: PositionCompetitionAnalysis,
      contractTerms?: InitialContractAcceptedTerms
    ) => {
      if (!careerDraft || !selectedCareerClub) return;
      soundEngine.unlock();
      const finalClub = acceptedClub ?? selectedCareerClub.club;
      const finalAnalysis = acceptedAnalysis ?? selectedCareerClub.analysis;
      if (acceptedClub && acceptedAnalysis) {
        setSelectedCareerClub({ club: acceptedClub, analysis: acceptedAnalysis });
      }
      void loadCareerModules()
        .then(({ career }) => {
          const saved = career.createAndSavePlayerCareer(careerDraft, undefined, Date.now(), {
            clubId: finalClub.id,
            leagueId: finalClub.leagueId,
            expectedSquadRole:
              contractTerms?.squadRole ?? finalAnalysis.expectedRole,
            contractTerms,
            difficulty: careerDifficulty,
          });
          setPlayerCareerSave(saved);
          setHasSavedCareerHint(true);
          setPostMatchReport(null);
          syncScreen('player_career_dashboard');
        })
        .catch((err) => {
          console.error('Failed to create Player Career:', err);
        });
    },
    [careerDifficulty, careerDraft, selectedCareerClub, syncScreen]
  );

  const handleOpenCareerPreMatch = useCallback(() => {
    const career = cachedCareerModules?.career;
    const activeInfo =
      playerCareerSave && career ? career.getCurrentCareerCalendarDay(playerCareerSave) : null;
    if (
      !activeInfo ||
      activeInfo.day.activityType !== 'match' ||
      activeInfo.day.status !== 'scheduled'
    ) {
      return;
    }
    soundEngine.unlock();
    syncModal(null);
    setPostMatchReport(null);
    if (activeInfo.day.fixture?.isInternational) {
      setCareerPreMatchMode('international');
    } else {
      setCareerPreMatchMode('club');
    }
    syncScreen('player_career_prematch');
  }, [playerCareerSave, syncModal, syncScreen]);

  const handleOpenInternationalPreMatch = useCallback(() => {
    const career = cachedCareerModules?.career;
    const activeInfo =
      playerCareerSave && career ? career.getCurrentCareerCalendarDay(playerCareerSave) : null;
    if (
      !activeInfo ||
      activeInfo.day.activityType !== 'match' ||
      activeInfo.day.status !== 'scheduled' ||
      !activeInfo.day.fixture?.isInternational
    ) {
      return;
    }
    soundEngine.unlock();
    syncModal(null);
    setPostMatchReport(null);
    setCareerPreMatchMode('international');
    syncScreen('player_career_prematch');
  }, [playerCareerSave, syncModal, syncScreen]);

  const handleStartCareerMatch = useCallback(
    (payload: CareerMatchLaunchPayload) => {
      const career = cachedCareerModules?.career;
      const currentSave = playerCareerSave ?? career?.loadPlayerCareerSave() ?? null;
      if (!currentSave) return;
      soundEngine.unlock();
      clearAllInputs();
      syncModal(null);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      if (autoRotateEnabled) {
        void tryLockLandscapeOrientation();
      }

      const savedCareerDifficulty = normalizeCareerDifficulty(currentSave.difficulty);

      const { teams } = resolveExhibitionTeams({
        homeClubId: payload.club.id,
        awayClubId: payload.opponent.id,
        homeKit: 'home',
        awayKit: 'home',
        halfDurationSec: careerHalfDurationSec,
        difficulty: savedCareerDifficulty,
      });

      activeCareerMatchRef.current = {
        club: payload.club,
        opponent: payload.opponent,
        saveSnapshot: currentSave,
        isInternational: payload.isInternational,
        isEuropean: payload.isEuropean,
        europeanCompetitionId: payload.europeanCompetitionId,
        fixtureIdHint: payload.fixtureIdHint,
        competitionId: payload.competitionId,
        competitionName: payload.competitionName,
        stageLabel: payload.stageLabel,
      };
      activeLineupsRef.current = {
        blue: payload.liveBlueLineup,
        red: payload.redLineup,
      };
      matchRecordedRef.current = false;

      const urlWeather = getInitialWeatherFromUrl();
      const careerTeammateProfiles = Object.values(currentSave.life?.teammates ?? {}).map((t) => ({
        playerId: t.playerId,
        personality: t.personality,
        relationshipScore: t.score,
      }));
      const todayCal = career ? career.getCurrentCareerCalendarDay(currentSave) : null;
      const weekNum = currentSave.calendar?.currentWeekNumber ?? 1;
      const activeDayIdx = currentSave.calendar?.activeDayIndex ?? 0;
      const absDay = Math.max(1, (weekNum - 1) * 7 + activeDayIdx + 1);
      const condExt = currentSave.development?.condition;
      startNewMatch(matchRef.current, careerHalfDurationSec, {
        teams,
        difficulty: savedCareerDifficulty,
        preferredCelebration: normalizeCelebrationPreference(
          currentSave.preferredCelebration ?? preferredCelebrationRef.current
        ),
        weather: urlWeather
          ? { initial: urlWeather, allowedCycle: [urlWeather] }
          : buildMatchWeatherInitOptionsForCareer(weekNum, activeDayIdx),
        teammateProfiles: careerTeammateProfiles,
        competitionId: payload.competitionId,
        competitionName: payload.competitionName,
        isInternational: payload.isInternational,
        lineups: {
          blue: payload.liveBlueLineup,
          red: payload.redLineup,
        },
        playerCareer: {
          playerRecordId: currentSave.player.id,
          playerRecord: currentSave.player,
          position: currentSave.player.primaryPosition as CareerPositionCode,
          startedMatch: payload.selection.careerPlayerStatus === 'starter',
          subbedOnMinute: payload.benchSim ? payload.benchSim.subMinute : 0,
          initialScore: payload.benchSim
            ? {
                blue: payload.benchSim.blueGoals,
                red: payload.benchSim.redGoals,
              }
            : undefined,
          fitness: currentSave.development?.fitness ?? 100,
          fatigue: currentSave.development?.fatigue ?? 0,
          recoveryCondition: condExt?.recoveryCondition ?? 85,
          matchSharpness: condExt?.matchSharpness ?? 78,
          consecutiveMatchesPlayed: condExt?.consecutiveMatchesPlayed ?? 0,
          managerTrust: currentSave.economy?.managerTrust ?? 52,
          managerRelationship: currentSave.life?.manager?.score ?? currentSave.economy?.managerTrust ?? 52,
          managedMinutesCap: payload.selection.managedMinutesCap ?? null,
          activeInjury: condExt?.activeInjury ?? null,
          dateLabel: todayCal?.day.dateLabel ?? 'Matchday',
          absoluteDay: absDay,
        },
      });

      if (payload.benchSim) {
        matchRef.current.refereeNotice = {
          title: `SUBBED ON · ${payload.benchSim.subMinute}'`,
          subtitle: payload.benchSim.summaryLine,
          card: null,
          timer: 4.5,
        };
      }

      syncScreen('playing');
      setHud(extractHudSnapshot(matchRef.current));
    },
    [
      autoRotateEnabled,
      careerHalfDurationSec,
      clearAllInputs,
      playerCareerSave,
      syncModal,
      syncScreen,
    ]
  );

  const handleSimulateUnplayedMatchday = useCallback(
    (payload: UnplayedMatchdayPayload) => {
      const career = cachedCareerModules?.career;
      if (!career) return;
      const currentSave = playerCareerSave ?? career.loadPlayerCareerSave();
      if (!currentSave) return;
      if (
        payload.selection.careerPlayerStatus !== 'unused_sub' &&
        payload.selection.careerPlayerStatus !== 'not_selected'
      ) {
        return;
      }
      soundEngine.unlock();
      const weekNum = currentSave.calendar?.currentWeekNumber ?? 1;
      const diff = (payload.club.ratings.overall - payload.opponent.ratings.overall) * 0.08;
      const seedA =
        ((payload.club.id.charCodeAt(0) * 17 + weekNum * 31 + payload.opponent.id.length * 13) %
          100) /
        100;
      const seedB =
        ((payload.opponent.id.charCodeAt(0) * 19 + weekNum * 23 + payload.club.id.length * 11) %
          100) /
        100;
      const homeScore = Math.max(0, Math.min(5, Math.round(1.25 + diff + (seedA - 0.4) * 2.2)));
      const awayScore = Math.max(0, Math.min(5, Math.round(1.1 - diff + (seedB - 0.4) * 2.1)));

      const res = career.resolveUnplayedCareerMatchDay(currentSave, {
        clubId: payload.club.id,
        clubCode: payload.club.shortName,
        clubName: payload.club.name,
        opponentClubId: payload.opponent.id,
        opponentCode: payload.opponent.shortName,
        opponentName: payload.opponent.name,
        homeScore,
        awayScore,
        selectionStatus: payload.selection.careerPlayerStatus,
        isInternational: payload.isInternational,
        isEuropean: payload.isEuropean,
        europeanCompetitionId: payload.europeanCompetitionId,
        fixtureIdHint: payload.fixtureIdHint,
        competitionId: payload.competitionId,
        competitionName: payload.competitionName,
        stageLabel: payload.stageLabel,
      });
      setPlayerCareerSave(res.save);
      syncScreen('player_career_dashboard');
    },
    [playerCareerSave, syncScreen]
  );

  const handleChangeExhibitionConfig = useCallback((next: ExhibitionConfig) => {
    exhibitionConfigRef.current = next;
    setExhibitionConfig(next);
  }, []);

  const handleStartMatch = useCallback(
    (lineups?: Partial<Record<'blue' | 'red', ResolvedTeamLineup>>) => {
      soundEngine.unlock();
      clearAllInputs();
      syncModal(null);
      activeCareerMatchRef.current = null;
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      if (autoRotateEnabled) {
        void tryLockLandscapeOrientation();
      }
      const cfg = exhibitionConfigRef.current;
      const { teams } = resolveExhibitionTeams(cfg);
      if (lineups) {
        activeLineupsRef.current = lineups;
      }
      const urlWeather = getInitialWeatherFromUrl();
      exhibitionWeatherSeedRef.current += 1;
      matchRecordedRef.current = false;
      startNewMatch(matchRef.current, cfg.halfDurationSec, {
        teams,
        difficulty: cfg.difficulty,
        matchRules: cfg.matchRules ?? 'friendly',
        preferredCelebration: preferredCelebrationRef.current,
        lineups: activeLineupsRef.current,
        weather: urlWeather
          ? { initial: urlWeather }
          : buildMatchWeatherInitOptionsForExhibition(new Date(), exhibitionWeatherSeedRef.current),
      });
      syncScreen('playing');
      setHud(extractHudSnapshot(matchRef.current));
    },
    [autoRotateEnabled, clearAllInputs, syncModal, syncScreen]
  );

  const handleChangePreferredCelebration = useCallback((next: GoalCelebrationPreference) => {
    const normalized = savePreferredCelebration(next);
    preferredCelebrationRef.current = normalized;
    setPreferredCelebration(normalized);
    setMatchPreferredCelebration(matchRef.current, normalized);
  }, []);

  const handleTriggerGoalCelebration = useCallback((celebrationId: GoalCelebrationId) => {
    if (triggerGoalCelebration(matchRef.current, celebrationId)) {
      setHud(extractHudSnapshot(matchRef.current));
    }
  }, []);

  const handleSkipGoalCelebration = useCallback(() => {
    if (skipGoalCelebration(matchRef.current)) {
      setHud(extractHudSnapshot(matchRef.current));
    }
  }, []);

  const handleSkipGoalReplay = useCallback(() => {
    if (skipGoalReplay(matchRef.current)) {
      setHud(extractHudSnapshot(matchRef.current));
    }
  }, []);

  const handleToggleGoalReplayPause = useCallback(() => {
    toggleGoalReplayPause(matchRef.current);
    setHud(extractHudSnapshot(matchRef.current));
  }, []);

  const handleRestartGoalReplay = useCallback(() => {
    if (restartGoalReplay(matchRef.current)) {
      setHud(extractHudSnapshot(matchRef.current));
    }
  }, []);

  const handleSetGoalReplaySpeed = useCallback((speed: number) => {
    setGoalReplaySpeed(matchRef.current, speed);
    setHud(extractHudSnapshot(matchRef.current));
  }, []);

  const handleSaveActiveGoalHighlight = useCallback(() => {
    void saveActiveGoalHighlight(matchRef.current).then((ok) => {
      if (ok) {
        setHud(extractHudSnapshot(matchRef.current));
      }
    });
  }, []);

  const handleMakeExhibitionSubstitution = useCallback(
    (playerOutId: string, benchIndex: number) => {
      const res = queueExhibitionSubstitution(matchRef.current, playerOutId, benchIndex);
      setHud(extractHudSnapshot(matchRef.current));
      return res;
    },
    []
  );

  const handleCancelExhibitionSubstitution = useCallback((pendingId: string) => {
    if (cancelQueuedExhibitionSubstitution(matchRef.current, pendingId)) {
      setHud(extractHudSnapshot(matchRef.current));
    }
  }, []);

  const handlePause = useCallback(() => {
    if (screenRef.current !== 'playing') return;
    const p = matchRef.current.phase;
    if (p === 'HALFTIME' || p === 'ET_BREAK' || p === 'ET_HALFTIME' || p === 'FULLTIME') return;
    clearAllInputs();
    syncScreen('paused');
    setHud(extractHudSnapshot(matchRef.current));
  }, [clearAllInputs, syncScreen]);

  const handleResume = useCallback(() => {
    if (screenRef.current !== 'paused') return;
    soundEngine.unlock();
    clearAllInputs();
    syncScreen('playing');
  }, [clearAllInputs, syncScreen]);

  const handleRestart = useCallback(() => {
    soundEngine.unlock();
    clearAllInputs();
    const cfg = exhibitionConfigRef.current;
    const { teams } = resolveExhibitionTeams(cfg);
    const urlWeather = getInitialWeatherFromUrl();
    exhibitionWeatherSeedRef.current += 1;
    matchRecordedRef.current = false;
    startNewMatch(matchRef.current, cfg.halfDurationSec, {
      teams,
      difficulty: cfg.difficulty,
      matchRules: cfg.matchRules ?? 'friendly',
      preferredCelebration: preferredCelebrationRef.current,
      lineups: activeLineupsRef.current,
      weather: urlWeather
        ? { initial: urlWeather }
        : buildMatchWeatherInitOptionsForExhibition(new Date(), exhibitionWeatherSeedRef.current),
    });
    syncScreen('playing');
    setHud(extractHudSnapshot(matchRef.current));
  }, [clearAllInputs, syncScreen]);

  const handleStartSecondHalf = useCallback(() => {
    soundEngine.unlock();
    clearAllInputs();
    startSecondHalf(matchRef.current);
    syncScreen('playing');
    setHud(extractHudSnapshot(matchRef.current));
  }, [clearAllInputs, syncScreen]);

  const handleStartExtraTime = useCallback(() => {
    soundEngine.unlock();
    clearAllInputs();
    startExtraTimeFirstHalf(matchRef.current);
    syncScreen('playing');
    setHud(extractHudSnapshot(matchRef.current));
  }, [clearAllInputs, syncScreen]);

  const handleStartExtraTimeSecondHalf = useCallback(() => {
    soundEngine.unlock();
    clearAllInputs();
    startExtraTimeSecondHalf(matchRef.current);
    syncScreen('playing');
    setHud(extractHudSnapshot(matchRef.current));
  }, [clearAllInputs, syncScreen]);

  const handleReturnTitle = useCallback(() => {
    clearAllInputs();
    tryUnlockOrientation();
    syncModal(null);
    const wasCareerMatch = activeCareerMatchRef.current !== null;
    activeCareerMatchRef.current = null;
    const cfg = exhibitionConfigRef.current;
    const { teams } = resolveExhibitionTeams(cfg);
    matchRef.current = createMatchState(cfg.halfDurationSec, {
      teams,
      difficulty: cfg.difficulty,
    });
    syncScreen(wasCareerMatch ? 'player_career_dashboard' : 'title');
    setHud(extractHudSnapshot(matchRef.current));
  }, [clearAllInputs, syncModal, syncScreen]);

  const handleResetCareerStats = useCallback(() => {
    setCareerStats(clearCareerStats());
  }, []);

  const handleToggleMute = useCallback(() => {
    soundEngine.unlock();
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      musicPlayer.setGlobalMuted(next);
      return next;
    });
  }, []);

  // Keep the single shared music player & stadium crowd ambience synchronized across scenes
  useEffect(() => {
    musicPlayer.syncSceneContext(screen);
    if (screen !== 'playing') {
      soundEngine.stopStadiumAmbience();
    }
  }, [screen]);

  const handleToggleRotate = useCallback(() => {
    setAutoRotateEnabled((prev) => {
      const next = !prev;
      if (next) {
        void tryLockLandscapeOrientation();
      } else {
        tryUnlockOrientation();
      }
      return next;
    });
  }, []);

  const handleToggleGoalkeeper = useCallback(() => {
    soundEngine.unlock();
    touchButtonsRef.current.gkToggleQueued = true;
  }, []);

  // Touch controls callbacks passed to MobileControls
  const touchCallbacks = useMemo<TouchControlCallbacks>(
    () => ({
      onJoystickMove: (x, y) => {
        soundEngine.unlock();
        touchJoyRef.current.x = x;
        touchJoyRef.current.y = y;
      },
      onButtonChange: (button, pressed) => {
        soundEngine.unlock();
        const tb = touchButtonsRef.current;
        if (button === 'tackle') {
          if (pressed) tb.tackleQueued = true;
        } else if (button === 'standing_tackle') {
          if (pressed) tb.standingTackleQueued = true;
        } else if (button === 'slide_tackle') {
          if (pressed) tb.slideTackleQueued = true;
        } else if (button === 'teammate_press') {
          tb.teammatePress = pressed;
        } else if (button === 'shootout_dive_left') {
          if (pressed) tb.shootoutDiveChoice = 'left';
        } else if (button === 'shootout_dive_center') {
          if (pressed) tb.shootoutDiveChoice = 'center';
        } else if (button === 'shootout_dive_right') {
          if (pressed) tb.shootoutDiveChoice = 'right';
        } else if (button === 'switch') {
          if (pressed) tb.switchQueued = true;
        } else if (button === 'pass') {
          tb.pass = pressed;
          if (pressed) tb.passTapQueued = true;
        } else if (button === 'shoot') {
          tb.shoot = pressed;
          if (pressed) tb.shootTapQueued = true;
        } else if (button === 'through') {
          tb.through = pressed;
          if (pressed) tb.throughTapQueued = true;
        } else if (button === 'cross') {
          tb.cross = pressed;
          if (pressed) tb.crossTapQueued = true;
        } else if (button === 'press') {
          tb.press = pressed;
        } else if (button === 'gk_pass') {
          tb.gkPass = pressed;
          if (pressed) tb.passTapQueued = true;
        } else if (button === 'gk_lob') {
          tb.gkLob = pressed;
          if (pressed) tb.gkLobTapQueued = true;
        } else if (button === 'gk_clear') {
          tb.gkClear = pressed;
          if (pressed) tb.gkClearTapQueued = true;
        } else if (button === 'gk_throw') {
          tb.gkThrow = pressed;
          if (pressed) tb.gkThrowTapQueued = true;
        } else if (button === 'gk_kick') {
          tb.gkKick = pressed;
          if (pressed) tb.gkKickTapQueued = true;
        } else if (button === 'gk_release') {
          if (pressed) tb.gkReleaseQueued = true;
        } else if (button === 'gk_dive_left') {
          if (pressed) tb.gkDiveLeftQueued = true;
        } else if (button === 'gk_dive_right') {
          if (pressed) tb.gkDiveRightQueued = true;
        } else if (button === 'gk_rush') {
          tb.gkRush = pressed;
        } else if (button === 'gk_position') {
          tb.gkPosition = pressed;
        } else {
          tb.sprint = pressed;
        }
      },
      onSkillSwipe: (direction) => {
        soundEngine.unlock();
        touchButtonsRef.current.skillSwipeQueued = direction;
        touchButtonsRef.current.skillSwipeBufferTimer = 0.24;
      },
    }),
    []
  );

  // Track viewport size across window resize & device orientation changes
  useEffect(() => {
    const syncViewport = () => {
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  // Sync body dataset & ensure canvas resizes immediately whenever rotation/stage dimensions change
  useEffect(() => {
    document.body.dataset.rotated = isRotated ? 'true' : 'false';
    resizeCanvasRef.current?.();
  }, [isRotated, stage.width, stage.height]);

  // Sync active weather condition and live match speech bubble to body dataset for observability
  useEffect(() => {
    document.body.dataset.weather = hud.weather.condition;
  }, [hud.weather.condition]);

  useEffect(() => {
    if (hud.activeChat) {
      document.body.dataset.chatText = hud.activeChat.text;
      document.body.dataset.chatEmotion = hud.activeChat.emotion;
      document.body.dataset.chatSpeaker = hud.activeChat.speakerName;
    } else {
      delete document.body.dataset.chatText;
      delete document.body.dataset.chatEmotion;
      delete document.body.dataset.chatSpeaker;
    }
  }, [hud.activeChat]);

  // Sync initial autostart & body data-state
  useEffect(() => {
    if (initialAuto) {
      const cfg = exhibitionConfigRef.current;
      const { teams } = resolveExhibitionTeams(cfg);
      const urlWeather = getInitialWeatherFromUrl();
      startNewMatch(matchRef.current, cfg.halfDurationSec, {
        teams,
        difficulty: cfg.difficulty,
        matchRules: cfg.matchRules ?? 'friendly',
        preferredCelebration: preferredCelebrationRef.current,
        weather: urlWeather
          ? { initial: urlWeather }
          : buildMatchWeatherInitOptionsForExhibition(new Date(), exhibitionWeatherSeedRef.current),
      });
      syncScreen('playing');
      setHud(extractHudSnapshot(matchRef.current));
    } else {
      document.body.dataset.state = screenRef.current;
    }
    return () => {
      tryUnlockOrientation();
    };
  }, [initialAuto, syncScreen]);

  // Keyboard listeners + focus-loss hygiene
  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      if (target.isContentEditable) return true;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;

      if (highlightsOpenRef.current) {
        if (code === 'Escape') {
          e.preventDefault();
          setHighlightsOpen(false);
        }
        return;
      }

      if (activeModalRef.current) {
        if (code === 'Escape') {
          e.preventDefault();
          syncModal(null);
        }
        return;
      }

      if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) {
        return;
      }

      if (screenRef.current === 'title') {
        if (code === 'Enter') {
          e.preventDefault();
          handleOpenExhibitionSetup();
        }
        return;
      }

      if (screenRef.current === 'exhibition_setup') {
        if (code === 'Escape') {
          e.preventDefault();
          syncScreen('title');
        }
        return;
      }

      if (
        screenRef.current === 'player_career_home' ||
        screenRef.current === 'player_career_create' ||
        screenRef.current === 'player_career_overview'
      ) {
        if (code === 'Escape') {
          e.preventDefault();
          if (screenRef.current === 'player_career_home') {
            syncScreen('title');
          } else {
            syncScreen('player_career_home');
          }
        }
        return;
      }

      // Only capture match keyboard shortcuts during active match or pause overlay
      if (screenRef.current !== 'playing' && screenRef.current !== 'paused') {
        return;
      }

      if (
        [
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'Space',
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
        ].includes(code)
      ) {
        e.preventDefault();
      }

      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        if (screenRef.current === 'playing') {
          handlePause();
        } else if (screenRef.current === 'paused') {
          handleResume();
        }
        return;
      }

      if (code === 'KeyM' && !e.repeat) {
        handleToggleMute();
        return;
      }

      if (screenRef.current !== 'playing') return;

      soundEngine.unlock();
      if (code === 'Tab') {
        e.preventDefault();
      }
      if (!e.repeat && matchRef.current.phase === 'GOAL_CELEBRATION') {
        if (code === 'Enter') {
          e.preventDefault();
          handleSkipGoalCelebration();
          return;
        }
        const digitMatch = /^Digit([0-9])$/.exec(code);
        const keyHint = digitMatch
          ? digitMatch[1]
          : code === 'Minus'
            ? '-'
            : code === 'Equal'
              ? '='
              : null;
        if (keyHint) {
          const matchedCel = GOAL_CELEBRATION_CATALOG.find((c) => c.keyHint === keyHint);
          if (matchedCel) {
            e.preventDefault();
            handleTriggerGoalCelebration(matchedCel.id);
            return;
          }
        }
      }
      if (!e.repeat && matchRef.current.phase === 'GOAL_REPLAY') {
        if (code === 'Enter') {
          e.preventDefault();
          handleSkipGoalReplay();
          return;
        }
        if (code === 'Space') {
          e.preventDefault();
          handleToggleGoalReplayPause();
          return;
        }
        if (code === 'KeyR') {
          e.preventDefault();
          handleRestartGoalReplay();
          return;
        }
      }
      if (!e.repeat && matchRef.current.phase === 'ET_BREAK' && code === 'Enter') {
        e.preventDefault();
        handleStartExtraTime();
        return;
      }
      if (!e.repeat && matchRef.current.phase === 'ET_HALFTIME' && code === 'Enter') {
        e.preventDefault();
        handleStartExtraTimeSecondHalf();
        return;
      }
      if (!e.repeat && matchRef.current.phase === 'PENALTY_SHOOTOUT' && matchRef.current.penaltyShootout) {
        const ps = matchRef.current.penaltyShootout;
        if (ps.kickingTeam === 'blue') {
          if (code === 'Space' || code === 'KeyJ') {
            touchButtonsRef.current.shootTapQueued = true;
          }
        } else {
          if (code === 'KeyA' || code === 'ArrowLeft' || code === 'KeyK') {
            touchButtonsRef.current.shootoutDiveChoice = 'left';
          } else if (code === 'KeyS' || code === 'ArrowDown' || code === 'KeyJ') {
            touchButtonsRef.current.shootoutDiveChoice = 'center';
          } else if (code === 'KeyD' || code === 'ArrowRight' || code === 'KeyL') {
            touchButtonsRef.current.shootoutDiveChoice = 'right';
          }
        }
      } else if (!e.repeat) {
        if (code === 'KeyG') {
          touchButtonsRef.current.gkToggleQueued = true;
        } else {
          const mode = matchRef.current.controlMode;
          if (mode === 'goalkeeper') {
            if (code === 'KeyJ') {
              touchButtonsRef.current.passTapQueued = true;
            } else if (code === 'KeyK') {
              touchButtonsRef.current.gkThrowTapQueued = true;
            } else if (code === 'KeyC') {
              touchButtonsRef.current.gkLobTapQueued = true;
            } else if (code === 'Space') {
              touchButtonsRef.current.gkClearTapQueued = true;
            } else if (code === 'KeyL' || code === 'KeyR') {
              touchButtonsRef.current.gkReleaseQueued = true;
            }
          } else if (mode === 'goalkeeper_defend') {
            if (code === 'KeyK') {
              touchButtonsRef.current.gkDiveLeftQueued = true;
            } else if (code === 'Space' || code === 'KeyL') {
              touchButtonsRef.current.gkDiveRightQueued = true;
            } else if (code === 'KeyQ' || code === 'Tab') {
              touchButtonsRef.current.switchQueued = true;
            }
          } else if (mode === 'defending') {
            if (code === 'KeyL') {
              touchButtonsRef.current.standingTackleQueued = true;
            } else if (code === 'KeyX') {
              touchButtonsRef.current.slideTackleQueued = true;
            } else if (code === 'KeyQ' || code === 'Tab' || code === 'KeyK') {
              touchButtonsRef.current.switchQueued = true;
            }
          } else {
            // attacking or set_piece
            if (code === 'KeyJ') {
              touchButtonsRef.current.passTapQueued = true;
            } else if (code === 'KeyK') {
              touchButtonsRef.current.throughTapQueued = true;
            } else if (code === 'KeyC') {
              touchButtonsRef.current.crossTapQueued = true;
            } else if (code === 'Space') {
              touchButtonsRef.current.shootTapQueued = true;
            } else if (code === 'KeyQ' || code === 'Tab') {
              touchButtonsRef.current.switchQueued = true;
            } else if (code === 'Digit1') {
              touchButtonsRef.current.skillSwipeQueued = 'right'; // stepover
              touchButtonsRef.current.skillSwipeBufferTimer = 0.24;
            } else if (code === 'Digit2') {
              touchButtonsRef.current.skillSwipeQueued = 'down'; // elastico
              touchButtonsRef.current.skillSwipeBufferTimer = 0.24;
            } else if (code === 'Digit3') {
              touchButtonsRef.current.skillSwipeQueued = 'left'; // lift
              touchButtonsRef.current.skillSwipeBufferTimer = 0.24;
            } else if (code === 'Digit4') {
              touchButtonsRef.current.skillSwipeQueued = 'up'; // flip
              touchButtonsRef.current.skillSwipeBufferTimer = 0.24;
            }
          }
        }
      }
      keysRef.current.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onBlur = () => {
      clearAllInputs();
    };

    const onVisibility = () => {
      if (document.hidden) clearAllInputs();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    clearAllInputs,
    handleOpenExhibitionSetup,
    handlePause,
    handleRestartGoalReplay,
    handleResume,
    handleSkipGoalCelebration,
    handleSkipGoalReplay,
    handleStartExtraTime,
    handleStartExtraTimeSecondHalf,
    handleStartMatch,
    handleToggleGoalReplayPause,
    handleToggleMute,
    handleTriggerGoalCelebration,
    syncModal,
    syncScreen,
  ]);

  // Isolated Canvas2D game loop (mounted once; HUD snapshots throttled to ~15Hz or discrete phase changes)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let viewport = { width: window.innerWidth, height: window.innerHeight };

    const resizeCanvas = () => {
      // Read pre-transform CSS layout dimensions (clientWidth/clientHeight) so
      // 90deg auto-rotation preserves true landscape canvas aspect ratio.
      const w = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth));
      const h = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight));
      const dpr = getEffectiveCanvasDpr(graphicsSettingsStore.get());
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      viewport = { width: w, height: h };
    };

    let rafId = 0;
    let lastTs = performance.now();
    let hudAccum = 0;
    let lastPhase = matchRef.current.phase;
    let lastChatBubbleId: number | null = matchRef.current.chat?.activeBubble?.id ?? null;
    let lastScoreKey = '0-0';
    let lastControlMode = matchRef.current.controlMode;
    let lastCanCross = matchRef.current.canCross;
    let lastGkHands = matchRef.current.ball.gkHoldingInHands;
    let lastActiveSkill: string | null = null;
    let lastOwnerId: string | null = matchRef.current.ball.ownerId;
    let lastControlledPlayerId: string = matchRef.current.controlledPlayerId;
    let lastSetPieceType: string | null = null;
    let lastSetPieceStage: string | null = null;
    let lastNoticeTitle: string | null = null;
    let lastGkManual = matchRef.current.gkManualSelected;
    let lastGkRushing = matchRef.current.gkRushing;
    let lastGkPositioning = matchRef.current.gkPositioning;
    let lastSubBannerKey: string | null = null;
    let lastInjuryKey: string | null = null;
    let lastCareerPitchKey: string | null = null;
    let lastTeammatePresserId: string | null = matchRef.current.teammatePresserId ?? null;
    let lastShootoutKey: string | null = null;
    let lastDrawnWhilePaused = false;

    const handleResizeRedraw = () => {
      resizeCanvas();
      lastDrawnWhilePaused = false;
    };

    resizeCanvasRef.current = handleResizeRedraw;
    resizeCanvas();

    const ro2 = new ResizeObserver(handleResizeRedraw);
    ro2.observe(canvas);
    window.addEventListener('resize', handleResizeRedraw);
    const unsubscribeGraphics = graphicsSettingsStore.subscribe(handleResizeRedraw);

    const loop = (now: number) => {
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      const state = matchRef.current;
      const currentScreen = screenRef.current;
      const inMenuScreen =
        currentScreen !== 'playing' &&
        currentScreen !== 'paused' &&
        currentScreen !== 'gameover';

      if (inMenuScreen) {
        soundEngine.stopStadiumAmbience();
        // Keep match simulation idle while user is navigating menus or Player Career screens
        rafId = window.requestAnimationFrame(loop);
        return;
      }

      if (currentScreen !== 'paused') {
        lastDrawnWhilePaused = false;
        const keys = keysRef.current;
        const tb = touchButtonsRef.current;

        let kx = 0;
        let ky = 0;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
        if (keys.has('KeyW') || keys.has('ArrowUp')) ky -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) ky += 1;
        if (kx !== 0 && ky !== 0) {
          const inv = 1 / Math.SQRT2;
          kx *= inv;
          ky *= inv;
        }

        const jx = touchJoyRef.current.x;
        const jy = touchJoyRef.current.y;
        const { moveX, moveY } = mergeMovementInput(jx, jy, kx, ky);
        const mode = state.controlMode;
        const isAttacking = mode === 'attacking';
        const isDefending = mode === 'defending';
        const isGk = mode === 'goalkeeper';
        const isGkDef = mode === 'goalkeeper_defend';
        const isSetPiece = mode === 'set_piece';
        const isShootout = state.phase === 'PENALTY_SHOOTOUT';
        const canKick = isAttacking || isSetPiece || isShootout;

        const input: InputState = {
          moveX,
          moveY,
          sprint:
            (isAttacking || isDefending || isSetPiece) &&
            (tb.sprint || tb.press || keys.has('ShiftLeft') || keys.has('ShiftRight')),
          passHeld: isGk
            ? tb.gkPass || keys.has('KeyJ')
            : canKick && (tb.pass || keys.has('KeyJ')),
          shootHeld:
            canKick &&
            (tb.shoot || keys.has('Space') || (isShootout && keys.has('KeyJ'))),
          throughHeld: canKick && (tb.through || keys.has('KeyK')),
          crossHeld: canKick && (tb.cross || keys.has('KeyC')),
          pressHeld:
            isDefending &&
            (tb.press || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyJ')),
          teammatePressHeld:
            isDefending &&
            (tb.teammatePress || keys.has('KeyE') || keys.has('KeyR')),
          tacklePressed: isDefending && (tb.tackleQueued || tb.slideTackleQueued),
          standingTacklePressed: isDefending && tb.standingTackleQueued,
          slideTacklePressed: isDefending && (tb.slideTackleQueued || tb.tackleQueued),
          shootoutDiveChoice: isShootout ? tb.shootoutDiveChoice : null,
          switchPressed: tb.switchQueued,
          passTapQueued: (canKick || isGk) && tb.passTapQueued,
          shootTapQueued: canKick && tb.shootTapQueued,
          throughTapQueued: canKick && tb.throughTapQueued,
          crossTapQueued: canKick && tb.crossTapQueued,
          gkThrowHeld: isGk && (tb.gkThrow || keys.has('KeyK')),
          gkThrowTapQueued: isGk && tb.gkThrowTapQueued,
          gkLobHeld: isGk && (tb.gkLob || keys.has('KeyC')),
          gkLobTapQueued: isGk && tb.gkLobTapQueued,
          gkClearHeld: isGk && (tb.gkClear || tb.gkKick || keys.has('Space')),
          gkClearTapQueued: isGk && (tb.gkClearTapQueued || tb.gkKickTapQueued),
          gkKickHeld: isGk && tb.gkKick,
          gkKickTapQueued: isGk && tb.gkKickTapQueued,
          gkReleasePressed: isGk && tb.gkReleaseQueued,
          gkTogglePressed: tb.gkToggleQueued,
          gkDiveLeftPressed: isGkDef && tb.gkDiveLeftQueued,
          gkDiveRightPressed: isGkDef && tb.gkDiveRightQueued,
          gkRushHeld:
            isGkDef && (tb.gkRush || keys.has('ShiftLeft') || keys.has('ShiftRight')),
          gkPositionHeld: isGkDef && (tb.gkPosition || keys.has('KeyJ')),
          chipModifier: keys.has('KeyE'),
          skillSwipe: isAttacking ? tb.skillSwipeQueued : null,
        };

        // Consume one-shot edges
        tb.tackleQueued = false;
        tb.standingTackleQueued = false;
        tb.slideTackleQueued = false;
        tb.shootoutDiveChoice = null;
        tb.switchQueued = false;
        tb.passTapQueued = false;
        tb.shootTapQueued = false;
        tb.throughTapQueued = false;
        tb.crossTapQueued = false;
        tb.gkLobTapQueued = false;
        tb.gkClearTapQueued = false;
        tb.gkThrowTapQueued = false;
        tb.gkKickTapQueued = false;
        tb.gkReleaseQueued = false;
        tb.gkToggleQueued = false;
        tb.gkDiveLeftQueued = false;
        tb.gkDiveRightQueued = false;

        // Keep skillSwipeQueued buffered for up to 0.24s if the player hasn't trapped the ball yet
        const controlledHasBallNow =
          state.ball.ownerId === state.controlledPlayerId;
        if (controlledHasBallNow || tb.skillSwipeBufferTimer <= 0) {
          tb.skillSwipeQueued = null;
          tb.skillSwipeBufferTimer = 0;
        } else {
          tb.skillSwipeBufferTimer = Math.max(0, tb.skillSwipeBufferTimer - dt);
        }

        stepMatch(state, input, dt, viewport);

        // Flush audio cues & update continuous living stadium crowd atmosphere
        if (state.pendingSounds.length > 0) {
          soundEngine.playEvents(state.pendingSounds);
          state.pendingSounds.length = 0;
        }
        soundEngine.updateStadiumAmbience(state, dt, currentScreen === 'playing');

        // Sync FULLTIME -> post-match report (Player Career) or gameover (Exhibition) & persist once
        if (state.phase === 'FULLTIME' && screenRef.current === 'playing') {
          const careerMeta = activeCareerMatchRef.current;
          if (careerMeta && state.playerCareer) {
            if (!matchRecordedRef.current) {
              matchRecordedRef.current = true;
              const statsSnapshot = { ...state.playerCareer.stats };
              const objectivesSnapshot = state.playerCareer.objectives.map((o) => ({ ...o }));
              const completedCount = objectivesSnapshot.filter((o) => o.completed).length;
              const finalRating = state.playerCareer.liveRating;

              const careerMod = cachedCareerModules?.career;
              let overallDelta = 0;
              if (careerMod) {
                const prevOverall = careerMeta.saveSnapshot.player.overall;
                const updatedSave = careerMod.applyCareerMatchResultToSave(careerMeta.saveSnapshot, {
                  clubId: careerMeta.club.id,
                  clubCode: careerMeta.club.code,
                  clubName: careerMeta.club.name,
                  opponentClubId: careerMeta.opponent.id,
                  opponentCode: careerMeta.opponent.code,
                  opponentName: careerMeta.opponent.name,
                  homeScore: state.score.blue,
                  awayScore: state.score.red,
                  matchStats: statsSnapshot,
                  rating: finalRating,
                  objectivesCompleted: completedCount,
                  objectivesTotal: objectivesSnapshot.length,
                  isInternational: careerMeta.isInternational,
                  isEuropean: careerMeta.isEuropean,
                  europeanCompetitionId: careerMeta.europeanCompetitionId,
                  fixtureIdHint: careerMeta.fixtureIdHint,
                  competitionId: careerMeta.competitionId,
                  competitionName: careerMeta.competitionName,
                  stageLabel: careerMeta.stageLabel,
                  goalEvents: state.goals.map((g) => ({ ...g })),
                  blueLineup: activeLineupsRef.current?.blue,
                  redLineup: activeLineupsRef.current?.red,
                  blueSaves: state.stats.blue.saves,
                  redSaves: state.stats.red.saves,
                  blueTackles: state.stats.blue.tackles,
                  redTackles: state.stats.red.tackles,
                  teammateInteractions: state.chat.teammateInteractions,
                });
                overallDelta = updatedSave.player.overall - prevOverall;
                setPlayerCareerSave(updatedSave);
              }
              setPostMatchReport({
                club: careerMeta.club,
                opponent: careerMeta.opponent,
                homeScore: state.score.blue,
                awayScore: state.score.red,
                position: state.playerCareer.position,
                stats: statsSnapshot,
                rating: finalRating,
                objectives: objectivesSnapshot,
                overallDelta,
              });
            }
            activeCareerMatchRef.current = null;
            tryUnlockOrientation();
            syncScreen('player_career_postmatch');
          } else {
            if (!matchRecordedRef.current) {
              matchRecordedRef.current = true;
              setCareerStats((prev) => {
                const updated = applyMatchResultToStats(prev, {
                  homeCode: state.teams.blue.code,
                  awayCode: state.teams.red.code,
                  homeName: state.teams.blue.name,
                  awayName: state.teams.red.name,
                  homeScore: state.score.blue,
                  awayScore: state.score.red,
                  difficulty: state.difficulty,
                  decidedBy: state.decidedBy,
                  penaltyScore: state.penaltyShootout
                    ? {
                        home: state.penaltyShootout.blueScore,
                        away: state.penaltyShootout.redScore,
                      }
                    : undefined,
                });
                saveCareerStats(updated);
                return updated;
              });
            }
            syncScreen('gameover');
          }
        }

        renderMatchFrame(ctx, state, viewport);

        // Throttled HUD updates + immediate sync on discrete state/mode/set-piece/referee changes
        hudAccum += dt;
        const scoreKey = `${state.score.blue}-${state.score.red}`;
        const controlledNow = state.players.find((p) => p.id === state.controlledPlayerId);
        const activeSkillNow = controlledNow?.skillType ?? null;
        const setPieceTypeNow = state.setPiece?.type ?? null;
        const setPieceStageNow = state.setPiece?.stage ?? null;
        const noticeTitleNow = state.refereeNotice?.title ?? null;
        const chatBubbleIdNow = state.chat?.activeBubble?.id ?? null;
        const subBannerKeyNow = state.substitutions?.activeBanner?.event.id ?? null;
        const injuryKeyNow = state.injuryAssessment
          ? `${state.injuryAssessment.playerId}:${state.injuryAssessment.outcome}`
          : null;
        const careerPitchKeyNow = state.playerCareer
          ? `${state.playerCareer.pitchStatus}:${state.playerCareer.watchSpeedMultiplier}:${state.playerCareer.coachBenchNote ?? ''}`
          : null;
        const shootoutKeyNow = state.penaltyShootout
          ? `${state.penaltyShootout.stage}:${state.penaltyShootout.kickingTeam}:${state.penaltyShootout.blueScore}-${state.penaltyShootout.redScore}:${state.penaltyShootout.userDiveChoice ?? ''}`
          : null;
        const discreteChange =
          state.phase !== lastPhase ||
          scoreKey !== lastScoreKey ||
          state.controlMode !== lastControlMode ||
          state.canCross !== lastCanCross ||
          state.ball.gkHoldingInHands !== lastGkHands ||
          state.ball.ownerId !== lastOwnerId ||
          state.controlledPlayerId !== lastControlledPlayerId ||
          activeSkillNow !== lastActiveSkill ||
          setPieceTypeNow !== lastSetPieceType ||
          setPieceStageNow !== lastSetPieceStage ||
          noticeTitleNow !== lastNoticeTitle ||
          chatBubbleIdNow !== lastChatBubbleId ||
          state.gkManualSelected !== lastGkManual ||
          state.gkRushing !== lastGkRushing ||
          state.gkPositioning !== lastGkPositioning ||
          state.teammatePresserId !== lastTeammatePresserId ||
          shootoutKeyNow !== lastShootoutKey ||
          subBannerKeyNow !== lastSubBannerKey ||
          injuryKeyNow !== lastInjuryKey ||
          careerPitchKeyNow !== lastCareerPitchKey;
        if (discreteChange || (currentScreen === 'playing' && hudAccum >= 0.08)) {
          hudAccum = 0;
          lastPhase = state.phase;
          lastScoreKey = scoreKey;
          lastControlMode = state.controlMode;
          lastCanCross = state.canCross;
          lastGkHands = state.ball.gkHoldingInHands;
          lastOwnerId = state.ball.ownerId;
          lastControlledPlayerId = state.controlledPlayerId;
          lastActiveSkill = activeSkillNow;
          lastSetPieceType = setPieceTypeNow;
          lastSetPieceStage = setPieceStageNow;
          lastNoticeTitle = noticeTitleNow;
          lastChatBubbleId = chatBubbleIdNow;
          lastGkManual = state.gkManualSelected;
          lastGkRushing = state.gkRushing;
          lastGkPositioning = state.gkPositioning;
          lastTeammatePresserId = state.teammatePresserId ?? null;
          lastShootoutKey = shootoutKeyNow;
          lastSubBannerKey = subBannerKeyNow;
          lastInjuryKey = injuryKeyNow;
          lastCareerPitchKey = careerPitchKeyNow;
          setHud(extractHudSnapshot(state));
        }
      } else if (!lastDrawnWhilePaused) {
        soundEngine.stopStadiumAmbience();
        renderMatchFrame(ctx, state, viewport);
        lastDrawnWhilePaused = true;
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      soundEngine.stopStadiumAmbience();
      resizeCanvasRef.current = null;
      unsubscribeGraphics();
      ro2.disconnect();
      window.removeEventListener('resize', handleResizeRedraw);
      disposeRendererCaches();
    };
  }, [syncScreen]);

  const showLiveHud =
    screen === 'playing' &&
    hud.phase !== 'HALFTIME' &&
    hud.phase !== 'ET_BREAK' &&
    hud.phase !== 'ET_HALFTIME' &&
    hud.phase !== 'FULLTIME';

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#0d141c]">
      <main
        data-testid="game-stage"
        data-rotated={isRotated ? 'true' : 'false'}
        className={`overflow-hidden bg-[#0d141c] ${
          screen === 'playing' || screen === 'paused' ? 'touch-none select-none' : ''
        }`}
        style={
          isRotated
            ? {
                position: 'fixed',
                top: '50%',
                left: '50%',
                width: `${stage.width}px`,
                height: `${stage.height}px`,
                transform: 'translate(-50%, -50%) rotate(90deg)',
                transformOrigin: 'center center',
              }
            : {
                position: 'relative',
                width: '100%',
                height: '100%',
              }
        }
      >
        {/* Isolated Full-Viewport HTML5 Canvas */}
        <canvas
          ref={canvasRef}
          data-testid="football-canvas"
          className="block h-full w-full touch-none select-none"
        />

        {/* Live Match Broadcast HUD & Mobile Touch Controls */}
        <Suspense
          fallback={
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0d141c]/85">
              <div className="rounded-2xl border border-white/10 bg-slate-900/95 px-5 py-3 text-xs font-extrabold uppercase tracking-widest text-emerald-300">
                Loading Football Blitz 2027...
              </div>
            </div>
          }
        >
        {showLiveHud && (
          <>
            <ScoreboardHUD
              hud={hud}
              muted={muted}
              compact={compactHud}
              showRotateToggle={isPortrait}
              rotated={isRotated}
              showMusicButton={false}
              musicOpen={false}
              musicPlaying={false}
              onPause={handlePause}
              onToggleMute={handleToggleMute}
              onToggleGoalkeeper={handleToggleGoalkeeper}
              onToggleRotate={handleToggleRotate}
            />
            {hud.phase !== 'GOAL_CELEBRATION' &&
              hud.phase !== 'GOAL_REPLAY' &&
              (!hud.playerCareer || hud.playerCareer.pitchStatus === 'on_pitch') && (
                <MobileControls
                  hud={hud}
                  callbacks={touchCallbacks}
                  rotated={isRotated}
                  compact={compactHud}
                />
              )}
            {hud.phase !== 'GOAL_CELEBRATION' && hud.phase !== 'GOAL_REPLAY' && (
              <MiniMapAndBars hud={hud} compact={compactHud} />
            )}
          </>
        )}

        {/* Official Opening Cinematic Intro */}
        {screen === 'intro' && <IntroVideoOverlay onComplete={handleFinishIntro} />}

        {/* Modular Main Menu, Exhibition Setup & Player Career Screens */}
        {screen === 'title' && (
          <MainMenu
            compactHeight={viewportSize.height <= 500}
            hasCareerSave={playerCareerSave !== null || hasSavedCareerHint}
            onSelectExhibition={handleOpenExhibitionSetup}
            onSelectPlayerCareer={handleOpenPlayerCareerHome}
            onOpenSettings={() => syncModal('settings')}
            onOpenStats={() => syncModal('stats')}
            onOpenControls={() => syncModal('controls')}
            onOpenHighlights={() => setHighlightsOpen(true)}
          />
        )}

        {screen === 'exhibition_setup' && (
          <ExhibitionSetup
            config={exhibitionConfig}
            onChangeConfig={handleChangeExhibitionConfig}
            onBack={() => syncScreen('title')}
            onOpenSettings={() => syncModal('settings')}
            onStartMatch={handleStartMatch}
          />
        )}

        {screen === 'player_career_home' && (
          <PlayerCareerHome
            savedCareer={playerCareerSave}
            onNewCareer={handleStartNewPlayerCareer}
            onContinueCareer={handleContinuePlayerCareer}
            onBack={() => syncScreen('title')}
          />
        )}

        {screen === 'player_career_difficulty' && (
          <PlayerCareerDifficultySelect
            draft={careerDraft}
            club={selectedCareerClub?.club ?? null}
            initialDifficulty={careerDifficulty}
            onGoBack={() => syncScreen('player_career_home')}
            onConfirmDifficulty={handleConfirmCareerDifficulty}
          />
        )}

        {screen === 'player_career_create' && (
          <PlayerCareerCreate
            initialDraft={careerDraft}
            difficulty={careerDifficulty}
            onBack={() => syncScreen('player_career_difficulty')}
            onComplete={handleCompletePlayerCreation}
          />
        )}

        {screen === 'player_career_club_select' && careerDraft && (
          <PlayerCareerClubSelect
            draft={careerDraft}
            difficulty={careerDifficulty}
            initialClubId={selectedCareerClub?.club.id ?? null}
            onBackToCreate={() => syncScreen('player_career_create')}
            onSelectClub={handleSelectCareerClub}
          />
        )}

        {screen === 'player_career_confirm' && careerDraft && selectedCareerClub && (
          <PlayerCareerConfirm
            draft={careerDraft}
            club={selectedCareerClub.club}
            analysis={selectedCareerClub.analysis}
            difficulty={careerDifficulty}
            onGoBack={() => syncScreen('player_career_club_select')}
            onConfirmCareer={handleConfirmCareer}
          />
        )}

        {screen === 'player_career_dashboard' && playerCareerSave && (
          <PlayerCareerDashboard
            save={playerCareerSave}
            onUpdateSave={(nextSave) => {
              setPlayerCareerSave(nextSave);
              if (nextSave.preferredCelebration) {
                const norm = normalizeCelebrationPreference(nextSave.preferredCelebration);
                preferredCelebrationRef.current = norm;
                setPreferredCelebration(norm);
              }
            }}
            onPlayNextMatch={handleOpenCareerPreMatch}
            onPlayInternationalMatch={handleOpenInternationalPreMatch}
            onBackToCareerHome={() => syncScreen('player_career_home')}
            onBackToMainMenu={() => syncScreen('title')}
          />
        )}

        {screen === 'player_career_prematch' &&
          playerCareerSave &&
          playerCareerSave.clubId &&
          cachedCareerModules &&
          (() => {
            const { career, club, db } = cachedCareerModules;
            const savedDifficulty = normalizeCareerDifficulty(playerCareerSave.difficulty);
            const activeCallUp = playerCareerSave.international?.activeCallUp;
            const currentWeek = playerCareerSave.calendar?.weeks.find(
              (w) => w.weekNumber === playerCareerSave.calendar?.currentWeekNumber
            );
            const intlFixtureDay = currentWeek?.days.find(
              (d) =>
                d.activityType === 'match' &&
                d.status === 'scheduled' &&
                d.fixture?.isInternational
            );
            const isIntlMode =
              careerPreMatchMode === 'international' &&
              Boolean(activeCallUp || intlFixtureDay?.fixture?.isInternational);

            if (isIntlMode) {
              const natTeam = career.findNationalTeamById(
                activeCallUp?.nationalTeamId ??
                  playerCareerSave.international?.nationalTeamId ??
                  ''
              );
              const oppNatTeam = career.findNationalTeamById(
                activeCallUp?.opponentNationalTeamId ??
                  intlFixtureDay?.fixture?.opponentClubId ??
                  ''
              );
              if (natTeam && oppNatTeam) {
                return (
                  <PlayerCareerPreMatch
                    save={playerCareerSave}
                    club={career.nationalTeamToClubMeta(natTeam)}
                    initialOpponent={career.nationalTeamToClubMeta(oppNatTeam)}
                    difficulty={savedDifficulty}
                    halfDurationSec={careerHalfDurationSec}
                    isInternationalMatch={true}
                    internationalCompetitionId={
                      activeCallUp?.competitionId ??
                      (intlFixtureDay?.fixture?.internationalCompetitionId as
                        | InternationalCompetitionId
                        | undefined)
                    }
                    internationalCompetitionName={
                      activeCallUp?.competitionName ?? intlFixtureDay?.fixture?.competitionName
                    }
                    internationalStageLabel={
                      activeCallUp?.stageLabel ?? intlFixtureDay?.fixture?.stageLabel
                    }
                    onChangeHalfDuration={setCareerHalfDurationSec}
                    onBackToDashboard={() => syncScreen('player_career_dashboard')}
                    onStartCareerMatch={handleStartCareerMatch}
                    onSimulateUnplayedMatchday={handleSimulateUnplayedMatchday}
                  />
                );
              }
            }

            const activeDayIdx = playerCareerSave.calendar?.activeDayIndex ?? 0;
            const activeScheduledClubDay =
              currentWeek?.days.find(
                (d) =>
                  d.dayIndex === activeDayIdx &&
                  d.activityType === 'match' &&
                  d.status === 'scheduled' &&
                  !d.fixture?.isInternational
              ) ??
              currentWeek?.days.find(
                (d) =>
                  d.activityType === 'match' &&
                  d.status === 'scheduled' &&
                  !d.fixture?.isInternational
              );
            const activeScheduledFixture = activeScheduledClubDay?.fixture;
            const scheduledClubOppId = activeScheduledFixture?.opponentClubId;
            const clubMeta = db.getOfflineClubById(playerCareerSave.clubId);
            const initialOpp = scheduledClubOppId
              ? db.getOfflineClubById(scheduledClubOppId)
              : club.pickCareerMatchOpponent(
                  playerCareerSave.clubId,
                  clubMeta.leagueId,
                  playerCareerSave.careerStats.appearances,
                  playerCareerSave.recentMatches[0]?.opponentClubId
                );

            return (
              <PlayerCareerPreMatch
                save={playerCareerSave}
                club={clubMeta}
                initialOpponent={initialOpp}
                difficulty={savedDifficulty}
                halfDurationSec={careerHalfDurationSec}
                isEuropeanMatch={Boolean(activeScheduledFixture?.isEuropean)}
                europeanCompetitionId={activeScheduledFixture?.europeanCompetitionId}
                europeanCompetitionName={activeScheduledFixture?.competitionName}
                europeanStageLabel={activeScheduledFixture?.stageLabel}
                europeanNeutralVenue={activeScheduledFixture?.europeanNeutralVenue}
                fixtureIdHint={activeScheduledFixture?.fixtureId}
                onChangeHalfDuration={setCareerHalfDurationSec}
                onBackToDashboard={() => syncScreen('player_career_dashboard')}
                onStartCareerMatch={handleStartCareerMatch}
                onSimulateUnplayedMatchday={handleSimulateUnplayedMatchday}
              />
            );
          })()}

        {screen === 'player_career_postmatch' && playerCareerSave && postMatchReport && (
          <PlayerCareerPostMatch
            save={playerCareerSave}
            report={postMatchReport}
            onContinueToDashboard={() => {
              setPostMatchReport(null);
              syncScreen('player_career_dashboard');
            }}
            onOpenHighlights={() => setHighlightsOpen(true)}
          />
        )}

        {screen === 'player_career_overview' && playerCareerSave && (
          <PlayerCareerOverview
            save={playerCareerSave}
            onBackToCareerHome={() => syncScreen('player_career_home')}
            onBackToMainMenu={() => syncScreen('title')}
          />
        )}

        {/* Kickoff, Goal Celebration, Goal Replay, Pause, Half-Time & Full-Time Overlays */}
        {(screen === 'playing' || screen === 'paused' || screen === 'gameover') && (
          <MatchOverlays
            screen={screen}
            hud={hud}
            compact={compactHud}
            onResume={handleResume}
            onRestart={handleRestart}
            onStartSecondHalf={handleStartSecondHalf}
            onStartExtraTime={handleStartExtraTime}
            onStartExtraTimeSecondHalf={handleStartExtraTimeSecondHalf}
            onReturnTitle={handleReturnTitle}
            onTriggerCelebration={handleTriggerGoalCelebration}
            onSkipCelebration={handleSkipGoalCelebration}
            onSkipReplay={handleSkipGoalReplay}
            onToggleReplayPause={handleToggleGoalReplayPause}
            onRestartReplay={handleRestartGoalReplay}
            onSetReplaySpeed={handleSetGoalReplaySpeed}
            onSaveHighlight={handleSaveActiveGoalHighlight}
            onOpenHighlights={() => setHighlightsOpen(true)}
            onMakeSubstitution={handleMakeExhibitionSubstitution}
            onCancelSubstitution={handleCancelExhibitionSubstitution}
          />
        )}

        {/* Menu Settings, Match Statistics & Controls Modals */}
        {activeModal !== null && (
          <MenuModals
            activeModal={activeModal}
            muted={muted}
            autoRotateEnabled={autoRotateEnabled}
            playIntroEnabled={playIntroEnabled}
            preferredCelebration={preferredCelebration}
            stats={careerStats}
            onClose={() => syncModal(null)}
            onToggleMute={handleToggleMute}
            onToggleAutoRotate={handleToggleRotate}
            onTogglePlayIntro={handleTogglePlayIntro}
            onChangePreferredCelebration={handleChangePreferredCelebration}
            onResetStats={handleResetCareerStats}
          />
        )}

        {/* Offline Saved Goal Highlights Gallery & Replay Player */}
        {highlightsOpen && (
          <HighlightsGalleryModal
            open={highlightsOpen}
            onClose={() => setHighlightsOpen(false)}
          />
        )}
        </Suspense>
      </main>
    </div>
  );
}

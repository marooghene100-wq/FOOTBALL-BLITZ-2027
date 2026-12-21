import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Award,
  BarChart3,
  BatteryCharging,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Crosshair,
  Dumbbell,
  FileText,
  Flame,
  Gamepad2,
  Gem,
  Globe,
  Heart,
  HeartPulse,
  History,
  Home,
  ListOrdered,
  Mic,
  Navigation,
  Play,
  Settings,
  Shield,
  Sparkles,
  Star,
  Table2,
  TrendingUp,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  ATTRIBUTE_DEFINITIONS,
  GOALKEEPER_ATTRIBUTE_KEYS,
  OUTFIELD_ATTRIBUTE_GROUPS,
  POSITION_PRIORITY_ATTRIBUTES,
} from '../../data/football/attributes';
import {
  findOfflineClubById,
  getOfflineClubById,
  getOfflineLeagueById,
  loadOfflinePlayersByNationality,
} from '../../data/football/offlineDb';
import { getRatingColorClass, getRatingTierLabel } from '../../data/football/ratings';
import type { AnyAttributeKey, LeagueId } from '../../data/football/types';
import {
  CAREER_DIFFICULTY_OPTIONS,
  clubToVisualMeta,
  getDifficultyDisplayLabel,
  normalizeCareerDifficulty,
  realClubToClubDefinition,
  type CareerDifficultyLevel,
} from '../../game/clubs';
import {
  getCelebrationPreferenceLabel,
  normalizeCelebrationPreference,
  type GoalCelebrationPreference,
} from '../../game/celebrations';
import { CelebrationPickerPanel } from './CelebrationPickerPanel';
import {
  acceptCareerContractRenewal,
  acceptCareerInternationalCallUp,
  acceptCareerTransferOffer,
  advanceCareerCalendarOneDay,
  answerCareerPressQuestion,
  applyCareerMedicalRehabToSave,
  applyCareerRestRecoveryToSave,
  applyCareerTrainingSessionToSave,
  attendCareerAwardCeremony,
  buildCareerAgentBriefing,
  completeCareerSeasonAndStartNext,
  type AwardCeremonyId,
  type AwardSpeechTone,
  type SeasonAwardCeremoniesReport,
  computeCareerLegacySummary,
  computeCombinedCareerRecords,
  computeLeaguePlayerLeaderboard,
  computeLeagueStandings,
  computeOverallDevelopmentProgressPct,
  computePlayerDevelopmentFactors,
  createInitialCareerSeasonWorld,
  createUefaSeasonWorld,
  declineCareerInternationalCallUp,
  dismissCareerEventPopup,
  dismissCareerPressConference,
  ensureCareerCalendarWeek,
  ensureLeagueSeasonInWorld,
  computeActivityRepetitionMultiplier,
  evaluateMatchEveTrainingAdvice,
  evaluateRetirementEligibility,
  evaluateTransferCompletionGate,
  findNationalTeamById,
  formatEuroCurrency,
  formatHeightImperial,
  formatTransferFee,
  getAllTrainableActivitiesForPosition,
  getAllTrainableCategoriesForPosition,
  getArchetypeMeta,
  getCareerPositionMeta,
  getCurrentCareerCalendarDay,
  getManagerTrustTier,
  getNationalTeamEligibility,
  getPendingCareerEventPopupQueue,
  getPlayerConditionStatus,
  getRelevantTrainingActivitiesForPosition,
  getRelevantTrainingCategoriesForPosition,
  getReputationTierLabel,
  getTrainingActivityById,
  getTrainingGroundDrillLabel,
  getTrainingGroundDrillTypeForCategory,
  getTrainingRestrictionForInjury,
  getTransferWindowStatus,
  INDIVIDUAL_AWARD_DEFINITIONS,
  markWorldNewsAsRead,
  nationalTeamToClubMeta,
  negotiateCareerContractOffer,
  normalizeCareerEventsState,
  normalizePlayerEconomyState,
  normalizeWorldFootballNewsState,
  performCareerLifeAction,
  performCareerSleepAction,
  performClubRecoveryFacilityAction,
  performOpenWorldFatigueActivity,
  preloadAllCareerSeasonSquads,
  preloadLeagueSeasonSquads,
  progressCareerTransferStage,
  purchaseCareerLifestyleItem,
  refreshCareerInternationalEvaluation,
  rejectCareerContractRenewal,
  rejectCareerTransferOffer,
  requestCareerContractRenewalOffer,
  requestCareerTransferListing,
  resolveCareerEventChoice,
  retireCareerPlayer,
  runNationalTeamCampTraining,
  sellCareerLifestyleItem,
  skipScheduledCareerTrainingDay,
  terminateCareerContractToFreeAgent,
  toggleCareerPropertyRental,
  applyPhoneMutationAndPersist,
  TRAINING_DURATIONS,
  TRAINING_INTENSITIES,
  triggerScheduledMediaInterview,
  updateCareerCalendarDay,
  updateCareerPreferredCelebration,
  updatePlayerCareerDifficulty,
  type CareerPositionCode,
  type CareerTrainingHistoryEntry,
  type ClubRecoveryFacilityKind,
  type ContractNegotiationOutcome,
  type ContractStatusLabel,
  type LifeSocialActionKind,
  type MedicalRehabActivityKind,
  type NegotiationTargetKind,
  type OpenWorldActivityKind,
  type PlayerCareerSave,
  type PlayerCareerWorldLocationId,
  type PressResponseTone,
  type RecoverySessionKind,
  type SleepChoiceKind,
  type TrainingAbsenceReason,
  type TrainingCategoryId,
  type TrainingDurationMinutes,
  type TrainingIntensity,
  type TrainingMinigameDrillType,
  type TrainingMinigameFeedback,
} from '../../game/playerCareer';
import {
  computeClubReputation,
  pickCareerMatchOpponent,
  type CareerSquadRole,
} from '../../game/playerCareerClub';
import { getMatchRatingBadgeClass } from '../../game/playerCareerMatch';
import type { SeasonPyramidResolutionReport } from '../../game/footballPyramid';
import type {
  CareerIndividualAwardRecord,
  CareerSeasonHistoryRecord,
  CareerTrophyRecord,
} from '../../game/playerCareerLegacy';
import { TeamCrest } from '../TeamCrest';
import { CreatedPlayerAvatar } from './ExhibitionCardArtwork';
import { getSquadRoleBadgeClass } from './PlayerCareerClubSelect';
import { PlayerCareerConditionPanel } from './PlayerCareerConditionPanel';
import type { ResolvedCareerEventOutcome } from './PlayerCareerEventPopup';
import type { PressAnswerFeedback } from './PlayerCareerPressConferenceModal';
import { StadiumMenuBackdrop } from './StadiumMenuBackdrop';
import { SmartphoneOverlay } from '../phone/SmartphoneOverlay';

const AwardsCeremonyModal = lazy(() =>
  import('./AwardsCeremonyModal').then((m) => ({ default: m.AwardsCeremonyModal }))
);
const EndOfSeasonSummaryModal = lazy(() =>
  import('./EndOfSeasonSummaryModal').then((m) => ({ default: m.EndOfSeasonSummaryModal }))
);
const PlayerCareerEventPopup = lazy(() =>
  import('./PlayerCareerEventPopup').then((m) => ({ default: m.PlayerCareerEventPopup }))
);
const PlayerCareerFinanceView = lazy(() =>
  import('./PlayerCareerFinanceView').then((m) => ({ default: m.PlayerCareerFinanceView }))
);
const PlayerCareerFixturesView = lazy(() =>
  import('./PlayerCareerFixturesView').then((m) => ({ default: m.PlayerCareerFixturesView }))
);
const PlayerCareerInternationalHub = lazy(() =>
  import('./PlayerCareerInternationalHub').then((m) => ({
    default: m.PlayerCareerInternationalHub,
  }))
);
const PlayerCareerLeagueTableView = lazy(() =>
  import('./PlayerCareerLeagueTableView').then((m) => ({ default: m.PlayerCareerLeagueTableView }))
);
const PlayerCareerLifeView = lazy(() =>
  import('./PlayerCareerLifeView').then((m) => ({ default: m.PlayerCareerLifeView }))
);
const PlayerCareerLifestyleView = lazy(() =>
  import('./PlayerCareerLifestyleView').then((m) => ({ default: m.PlayerCareerLifestyleView }))
);
const PlayerCareerPressConferenceModal = lazy(() =>
  import('./PlayerCareerPressConferenceModal').then((m) => ({
    default: m.PlayerCareerPressConferenceModal,
  }))
);
const PlayerCareerStatsView = lazy(() =>
  import('./PlayerCareerStatsView').then((m) => ({ default: m.PlayerCareerStatsView }))
);
const PlayerCareerTrainingGround = lazy(() =>
  import('./PlayerCareerTrainingGround').then((m) => ({ default: m.PlayerCareerTrainingGround }))
);
const PlayerCareerWorldNewsView = lazy(() =>
  import('./PlayerCareerWorldNewsView').then((m) => ({ default: m.PlayerCareerWorldNewsView }))
);
const OpenWorldView = lazy(() =>
  import('../openWorld/OpenWorldView').then((m) => ({ default: m.OpenWorldView }))
);
const EuropeanCompetitionsView = lazy(() =>
  import('./EuropeanCompetitionsView').then((m) => ({ default: m.EuropeanCompetitionsView }))
);
const GraphicsSettingsPanel = lazy(() =>
  import('./GraphicsSettingsPanel').then((m) => ({ default: m.GraphicsSettingsPanel }))
);

type CareerNavTabId =
  | 'overview'
  | 'world_news'
  | 'calendar'
  | 'fixtures'
  | 'league_table'
  | 'european'
  | 'player_stats'
  | 'club'
  | 'life'
  | 'lifestyle'
  | 'finance'
  | 'career_stats';

const CAREER_NAV_TABS: ReadonlyArray<{
  id: CareerNavTabId;
  label: string;
}> = [
  { id: 'overview', label: 'Overview' },
  { id: 'world_news', label: 'World Football News' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'fixtures', label: 'Fixtures' },
  { id: 'league_table', label: 'League Table' },
  { id: 'european', label: 'European' },
  { id: 'player_stats', label: 'Player Stats' },
  { id: 'club', label: 'Club' },
  { id: 'life', label: 'Life & People' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'finance', label: 'Finance' },
  { id: 'career_stats', label: 'Career Stats' },
];

interface PlayerCareerDashboardProps {
  save: PlayerCareerSave;
  onUpdateSave?: (nextSave: PlayerCareerSave) => void;
  onPlayNextMatch: () => void;
  onPlayInternationalMatch?: () => void;
  onBackToCareerHome: () => void;
  onBackToMainMenu: () => void;
}

function getBarColorClass(value: number): string {
  if (value >= 82) return 'bg-emerald-400';
  if (value >= 74) return 'bg-sky-400';
  if (value >= 65) return 'bg-amber-400';
  return 'bg-slate-400';
}

function getConditionBadgeClasses(tone: ReturnType<typeof getPlayerConditionStatus>['tone']): string {
  switch (tone) {
    case 'emerald':
      return 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200';
    case 'sky':
      return 'border-sky-400/45 bg-sky-500/20 text-sky-200';
    case 'amber':
      return 'border-amber-400/45 bg-amber-500/20 text-amber-200';
    case 'orange':
      return 'border-orange-400/50 bg-orange-500/20 text-orange-200';
    case 'rose':
      return 'border-rose-400/50 bg-rose-500/25 text-rose-200';
  }
}

function getGradeBadgeClasses(grade: CareerTrainingHistoryEntry['qualityGrade']): string {
  switch (grade) {
    case 'Excellent':
      return 'border-emerald-400/50 bg-emerald-500/25 text-emerald-200';
    case 'Good':
      return 'border-sky-400/50 bg-sky-500/25 text-sky-200';
    case 'Standard':
      return 'border-amber-400/50 bg-amber-500/25 text-amber-200';
    case 'Low':
      return 'border-rose-400/50 bg-rose-500/25 text-rose-200';
  }
}

function getContractStatusBadgeClass(status: ContractStatusLabel): string {
  switch (status) {
    case 'Renewal Offered':
      return 'border-amber-400/55 bg-amber-500/25 text-amber-200';
    case 'Expiring Soon':
      return 'border-rose-400/55 bg-rose-500/25 text-rose-200';
    case 'Final Year':
      return 'border-orange-400/55 bg-orange-500/20 text-orange-200';
    case 'Active':
    default:
      return 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200';
  }
}

export const PlayerCareerDashboard: React.FC<PlayerCareerDashboardProps> = ({
  save,
  onUpdateSave,
  onPlayNextMatch,
  onPlayInternationalMatch,
  onBackToCareerHome,
  onBackToMainMenu,
}) => {
  const [activeNavTab, setActiveNavTab] = useState<CareerNavTabId>('overview');
  const [inspectedLeagueId, setInspectedLeagueId] = useState<LeagueId>(
    () => (save.leagueId as LeagueId | undefined) ?? 'premier-league'
  );
  const [squadsLoadedTick, setSquadsLoadedTick] = useState(0);
  const [showAttributes, setShowAttributes] = useState(false);
  const [showNationalSquadList, setShowNationalSquadList] = useState(false);
  const [confirmRetirement, setConfirmRetirement] = useState(false);
  const [confirmTerminateContract, setConfirmTerminateContract] = useState(false);
  const [negotiationModal, setNegotiationModal] = useState<{
    kind: NegotiationTargetKind;
    offerIdOrClubId?: string;
    clubName: string;
    baselineSalary: number;
    baselineDurationYears: number;
    baselineSquadRole: CareerSquadRole;
    salary: number;
    durationYears: number;
    squadRole: CareerSquadRole;
    signingBonus?: number;
    releaseClause?: number;
    round: number;
    lastOutcome: ContractNegotiationOutcome | null;
  } | null>(null);
  const [trainingLaunch, setTrainingLaunch] = useState<{
    drillType: TrainingMinigameDrillType;
    activityId: string;
    durationMinutes: TrainingDurationMinutes;
    intensity: TrainingIntensity;
    calendarDay?: { weekNumber: number; dayIndex: number };
  } | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [endOfSeasonModal, setEndOfSeasonModal] = useState<{
    report: SeasonPyramidResolutionReport;
    completedSeason?: CareerSeasonHistoryRecord | null;
    trophiesWon?: CareerTrophyRecord[];
    individualAwardsWon?: CareerIndividualAwardRecord[];
    ceremoniesReport?: SeasonAwardCeremoniesReport | null;
  } | null>(null);
  const [awardsCeremonyModal, setAwardsCeremonyModal] = useState<{
    seasonLabel: string;
    initialCeremonyId?: AwardCeremonyId | null;
  } | null>(null);
  const [resolvedEventOutcome, setResolvedEventOutcome] =
    useState<ResolvedCareerEventOutcome | null>(null);
  const [showCareerSettingsModal, setShowCareerSettingsModal] = useState(false);
  const [pendingDifficultyChange, setPendingDifficultyChange] =
    useState<CareerDifficultyLevel | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [openWorldOpen, setOpenWorldOpen] = useState(false);

  const handlePhoneSaveUpdate = (nextPhoneSave: PlayerCareerSave, bannerMessage?: string) => {
    const persisted = applyPhoneMutationAndPersist(nextPhoneSave, (s) => s);
    onUpdateSave?.(persisted);
    if (bannerMessage) setStatusBanner(bannerMessage);
  };

  const activeCareerDifficulty = normalizeCareerDifficulty(save.difficulty);
  const activeDifficultyLabel = getDifficultyDisplayLabel(activeCareerDifficulty);
  const activeCareerCelebration = normalizeCelebrationPreference(save.preferredCelebration);

  const handleChangeCareerCelebration = (nextPref: GoalCelebrationPreference) => {
    const updated = updateCareerPreferredCelebration(save, nextPref);
    onUpdateSave?.(updated);
    setStatusBanner(
      `Goal celebration set to ${getCelebrationPreferenceLabel(nextPref)}.`
    );
  };

  const handleConfirmDifficultyChange = () => {
    if (!pendingDifficultyChange) return;
    const updated = updatePlayerCareerDifficulty(save, pendingDifficultyChange);
    onUpdateSave?.(updated);
    setStatusBanner(
      `Career difficulty updated to ${getDifficultyDisplayLabel(pendingDifficultyChange)}. All future club and international matches will use this difficulty.`
    );
    setPendingDifficultyChange(null);
    setShowCareerSettingsModal(false);
  };

  const player = save.player;
  const dev = save.development;
  const pos = player.primaryPosition as CareerPositionCode;
  const posMeta = getCareerPositionMeta(pos);
  const archetypeMeta = player.archetype ? getArchetypeMeta(player.archetype) : null;
  const stats = save.careerStats;
  const intl = save.international;
  const legacy = save.legacy;
  const isRetired = Boolean(legacy?.isRetired);
  const retirementReport = legacy?.retirementReport ?? null;
  const eventsState = useMemo(() => normalizeCareerEventsState(save.events), [save.events]);
  const worldNewsState = useMemo(
    () =>
      normalizeWorldFootballNewsState(save.worldNews, {
        seasonLabel: save.seasonLabel,
        clubId: save.clubId,
        leagueId: save.leagueId,
        seasonWorld: save.seasonWorld,
      }),
    [save.worldNews, save.seasonLabel, save.clubId, save.leagueId, save.seasonWorld]
  );
  const worldTransferWindow = useMemo(
    () =>
      getTransferWindowStatus(
        save.leagueId,
        save.calendar?.currentWeekNumber ?? 1,
        save.calendar?.activeDayIndex ?? 0,
        save.seasonLabel
      ),
    [save.leagueId, save.calendar?.currentWeekNumber, save.calendar?.activeDayIndex, save.seasonLabel]
  );
  const pendingEventPopupQueue = useMemo(
    () => getPendingCareerEventPopupQueue(eventsState),
    [eventsState]
  );
  const activePopupEvent = pendingEventPopupQueue[0] ?? null;

  useEffect(() => {
    if (save.leagueId) {
      setInspectedLeagueId(save.leagueId as LeagueId);
    }
  }, [save.leagueId]);

  useEffect(() => {
    let active = true;
    void preloadAllCareerSeasonSquads().then(() => {
      if (active) setSquadsLoadedTick((t) => t + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectInspectedLeague = (leagueId: LeagueId) => {
    setInspectedLeagueId(leagueId);
    void preloadLeagueSeasonSquads(leagueId).then(() => {
      setSquadsLoadedTick((t) => t + 1);
    });
  };

  // Ensure the 12-league player pool for the player's nationality is preloaded in memory
  useEffect(() => {
    let active = true;
    void loadOfflinePlayersByNationality(player.nationality).then(() => {
      if (!active) return;
      const refreshed = refreshCareerInternationalEvaluation(save);
      if (
        refreshed.international?.currentEvaluation.selectionScore !==
          save.international?.currentEvaluation.selectionScore ||
        Boolean(refreshed.international?.activeCallUp) !==
          Boolean(save.international?.activeCallUp)
      ) {
        onUpdateSave?.(refreshed);
      }
    });
    return () => {
      active = false;
    };
  }, [player.nationality, player.overall, stats.appearances]);

  const relevantCategories = useMemo(
    () => getAllTrainableCategoriesForPosition(pos),
    [pos]
  );

  const [selectedCategory, setSelectedCategory] = useState<TrainingCategoryId>(
    () => relevantCategories.find((c) => c.isPrimaryForPosition)?.id ?? relevantCategories[0]?.id ?? 'shooting'
  );

  useEffect(() => {
    if (!relevantCategories.some((c) => c.id === selectedCategory)) {
      setSelectedCategory(
        relevantCategories.find((c) => c.isPrimaryForPosition)?.id ??
          relevantCategories[0]?.id ??
          'shooting'
      );
    }
  }, [relevantCategories, selectedCategory]);

  const categoryActivities = useMemo(
    () => getAllTrainableActivitiesForPosition(pos, selectedCategory),
    [pos, selectedCategory]
  );

  const [selectedActivityId, setSelectedActivityId] = useState<string>(
    () => categoryActivities[0]?.id ?? ''
  );
  const [selectedDuration, setSelectedDuration] = useState<TrainingDurationMinutes>(60);
  const [selectedIntensity, setSelectedIntensity] = useState<TrainingIntensity>('medium');
  const [latestResult, setLatestResult] = useState<CareerTrainingHistoryEntry | null>(
    () => dev.trainingHistory[0] ?? null
  );

  // Weekly Calendar state
  const [viewedWeekNumber, setViewedWeekNumber] = useState<number>(
    () => save.calendar?.currentWeekNumber ?? 1
  );
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(
    () => save.calendar?.activeDayIndex ?? 0
  );

  useEffect(() => {
    if (save.calendar) {
      setViewedWeekNumber(save.calendar.currentWeekNumber);
      setSelectedDayIndex(save.calendar.activeDayIndex);
    }
  }, [save.calendar?.currentWeekNumber, save.calendar?.activeDayIndex]);

  useEffect(() => {
    if (!categoryActivities.some((a) => a.id === selectedActivityId)) {
      const first = categoryActivities[0];
      if (first) {
        setSelectedActivityId(first.id);
        setSelectedDuration(first.defaultDuration);
        setSelectedIntensity(first.defaultIntensity);
      }
    }
  }, [categoryActivities, selectedActivityId]);

  const selectedActivity = useMemo(
    () =>
      categoryActivities.find((a) => a.id === selectedActivityId) ??
      categoryActivities[0] ??
      null,
    [categoryActivities, selectedActivityId]
  );

  // All position-relevant activities across all categories (for calendar drill picker)
  const allPositionActivities = useMemo(
    () => getRelevantTrainingActivitiesForPosition(pos),
    [pos]
  );

  const conditionStatus = useMemo(
    () => getPlayerConditionStatus(dev.fitness, dev.fatigue),
    [dev.fitness, dev.fatigue]
  );

  const overallDevProgressPct = useMemo(
    () => computeOverallDevelopmentProgressPct(player, dev),
    [player, dev]
  );

  const devFactors = useMemo(
    () =>
      computePlayerDevelopmentFactors({
        age: player.age,
        currentOverall: player.overall,
        potential: dev.potential,
        fitness: dev.fitness,
        fatigue: dev.fatigue,
        consistency: dev.consistency,
        durationMinutes: selectedDuration,
        intensity: selectedIntensity,
        careerStats: stats,
      }),
    [player, dev, stats, selectedDuration, selectedIntensity]
  );

  const club = useMemo(
    () => (save.clubId ? getOfflineClubById(save.clubId) : null),
    [save.clubId]
  );
  const league = useMemo(
    () => (club ? getOfflineLeagueById(club.leagueId) : null),
    [club]
  );
  const clubRep = useMemo(
    () => (club ? computeClubReputation(club, league) : null),
    [club, league]
  );
  const economyState = useMemo(
    () =>
      normalizePlayerEconomyState(save.economy, {
        player,
        club: save.clubId ? findOfflineClubById(save.clubId) ?? null : null,
        contract: save.contract ?? null,
        squadRole: save.expectedSquadRole,
      }),
    [save.economy, player, save.clubId, save.contract, save.expectedSquadRole]
  );

  const activeSeasonWorld = useMemo(
    () =>
      save.seasonWorld ??
      createInitialCareerSeasonWorld({
        seasonLabel: save.seasonLabel,
        primaryLeagueId: save.leagueId,
      }),
    [save.seasonWorld, save.seasonLabel, save.leagueId, squadsLoadedTick]
  );

  const userLeagueId: LeagueId =
    (save.leagueId as LeagueId | undefined) ?? 'premier-league';

  const userLeagueSnapshot = useMemo(() => {
    const { leagueState } = ensureLeagueSeasonInWorld(
      activeSeasonWorld,
      userLeagueId,
      save.seasonLabel
    );
    const standings = computeLeagueStandings(leagueState, save.clubId);
    const userRow = standings.find((r) => r.club.id === save.clubId) ?? null;
    const topScorer = computeLeaguePlayerLeaderboard(leagueState, 'golden_boot', 1)[0] ?? null;
    const topAssists = computeLeaguePlayerLeaderboard(leagueState, 'assists', 1)[0] ?? null;
    const topCleanSheet =
      computeLeaguePlayerLeaderboard(leagueState, 'clean_sheets', 1)[0] ?? null;
    return {
      leagueState,
      standings,
      userRow,
      topScorer,
      topAssists,
      topCleanSheet,
    };
  }, [activeSeasonWorld, userLeagueId, save.seasonLabel, save.clubId, squadsLoadedTick]);

  const activeUefaWorld = useMemo(
    () =>
      activeSeasonWorld.uefaWorld ??
      createUefaSeasonWorld({
        seasonLabel: save.seasonLabel,
        squadOverrides: save.worldNews?.squadOverrides,
      }),
    [activeSeasonWorld.uefaWorld, save.seasonLabel, save.worldNews?.squadOverrides]
  );

  const nextOpponent = useMemo(() => {
    if (!club) return null;
    const currentWeek = save.calendar?.weeks.find(
      (w) => w.weekNumber === save.calendar?.currentWeekNumber
    );
    const activeDayIdx = save.calendar?.activeDayIndex ?? 0;
    const scheduledOppId =
      currentWeek?.days.find(
        (d) =>
          d.dayIndex === activeDayIdx &&
          d.activityType === 'match' &&
          d.status === 'scheduled' &&
          !d.fixture?.isInternational
      )?.fixture?.opponentClubId ??
      currentWeek?.days.find(
        (d) =>
          d.activityType === 'match' &&
          d.status === 'scheduled' &&
          !d.fixture?.isInternational
      )?.fixture?.opponentClubId ??
      currentWeek?.days.find(
        (d) => d.activityType === 'match' && !d.fixture?.isInternational
      )?.fixture?.opponentClubId;
    if (scheduledOppId) {
      const scheduledOpp = getOfflineClubById(scheduledOppId);
      if (scheduledOpp) return scheduledOpp;
    }
    return pickCareerMatchOpponent(club.id, club.leagueId, stats.appearances);
  }, [club, save.calendar, stats.appearances]);

  const clubVisual = useMemo(
    () => (club ? clubToVisualMeta(realClubToClubDefinition(club), 'home') : null),
    [club]
  );
  const oppVisual = useMemo(
    () => (nextOpponent ? clubToVisualMeta(realClubToClubDefinition(nextOpponent), 'home') : null),
    [nextOpponent]
  );

  // Agent briefing derived from live contract, renewal & transfer offers
  const agentBriefing = useMemo(() => {
    if (!club || !save.contract) return null;
    return buildCareerAgentBriefing({
      player,
      development: dev,
      contract: save.contract,
      renewalOffer: save.renewalOffer ?? null,
      transferOffers: save.transferOffers ?? [],
      careerStats: stats,
    });
  }, [club, dev, player, save.contract, save.renewalOffer, save.transferOffers, stats]);

  const activeCalendarWeek = useMemo(() => {
    const weeks = save.calendar?.weeks ?? [];
    return (
      weeks.find((w) => w.weekNumber === viewedWeekNumber) ??
      weeks.find((w) => w.weekNumber === save.calendar?.currentWeekNumber) ??
      weeks[0] ??
      null
    );
  }, [save.calendar, viewedWeekNumber]);

  const selectedCalendarDay = useMemo(() => {
    if (!activeCalendarWeek) return null;
    return (
      activeCalendarWeek.days.find((d) => d.dayIndex === selectedDayIndex) ??
      activeCalendarWeek.days[0] ??
      null
    );
  }, [activeCalendarWeek, selectedDayIndex]);

  const prioritySet = useMemo(
    () => new Set(POSITION_PRIORITY_ATTRIBUTES[pos] ?? []),
    [pos]
  );

  const summaryAttrs: Array<{ label: string; value: number }> =
    player.attributes.kind === 'goalkeeper'
      ? [
          { label: 'DIV', value: player.attributes.diving },
          { label: 'HAN', value: player.attributes.handling },
          { label: 'REF', value: player.attributes.reflexes },
          { label: 'POS', value: player.attributes.positioning },
          { label: 'DIS', value: player.attributes.distribution },
          { label: 'PHY', value: player.attributes.physicality },
        ]
      : [
          { label: 'PAC', value: player.attributes.pace },
          { label: 'SHO', value: player.attributes.shooting },
          { label: 'PAS', value: player.attributes.passing },
          { label: 'DRI', value: player.attributes.dribbling },
          { label: 'DEF', value: player.attributes.defending },
          { label: 'PHY', value: player.attributes.physicality },
        ];

  const isGk = pos === 'GK';
  const isDefender = pos === 'CB' || pos === 'LB' || pos === 'RB' || pos === 'CDM';
  const ovrGainSinceStart = Math.max(0, player.overall - dev.startingOverall);

  const getAttrRating = (key: AnyAttributeKey): number => {
    const detailed = player.detailedAttributes;
    if (!detailed) return 60;
    if (detailed.kind === 'goalkeeper') {
      return (detailed as unknown as Record<string, number>)[key] ?? 60;
    }
    return (detailed as unknown as Record<string, number>)[key] ?? 60;
  };

  const getAttrGrowthDelta = (key: AnyAttributeKey): number => {
    const current = getAttrRating(key);
    const initial = dev.startingAttributes[key] ?? current;
    return Math.max(0, current - initial);
  };

  const todayCalendarInfo = useMemo(
    () => getCurrentCareerCalendarDay(save),
    [save]
  );
  const todayWeek = todayCalendarInfo?.week ?? null;
  const todayDay = todayCalendarInfo?.day ?? null;
  const isTodayMatchDay = Boolean(
    todayDay && todayDay.activityType === 'match' && todayDay.status === 'scheduled'
  );
  const isTodayCompleted = Boolean(todayDay && todayDay.status === 'completed');
  const isTodayRestDay = Boolean(
    todayDay && todayDay.activityType === 'rest' && todayDay.status === 'scheduled'
  );
  const isTodayTrainingAvailable = Boolean(
    todayDay && todayDay.activityType === 'training' && todayDay.status === 'scheduled'
  );
  const isMatchTomorrow = useMemo(() => {
    if (!todayWeek || !todayDay) return false;
    const nextDay = todayWeek.days.find((d) => d.dayIndex === todayDay.dayIndex + 1);
    return Boolean(nextDay && nextDay.activityType === 'match');
  }, [todayWeek, todayDay]);
  const matchEveAdvice = useMemo(
    () =>
      evaluateMatchEveTrainingAdvice({
        isMatchTomorrow,
        fitness: dev.fitness,
        fatigue: dev.fatigue,
        requestedIntensity: selectedIntensity,
        requestedDuration: selectedDuration,
      }),
    [isMatchTomorrow, dev.fitness, dev.fatigue, selectedIntensity, selectedDuration]
  );

  const handleSelectActivity = (activityId: string) => {
    setSelectedActivityId(activityId);
    const found = categoryActivities.find((a) => a.id === activityId);
    if (found) {
      setSelectedDuration(found.defaultDuration);
      setSelectedIntensity(found.defaultIntensity);
    }
  };

  const handleAdvanceDay = () => {
    if (isRetired) return;
    const outcome = advanceCareerCalendarOneDay(save, {
      durationMinutes: selectedDuration,
      intensity: selectedIntensity,
    });
    if (outcome.trainingOrRestResult) {
      setLatestResult(outcome.trainingOrRestResult);
    }
    onUpdateSave?.(outcome.save);
    const notesText =
      outcome.notifications.length > 0
        ? ` ${outcome.notifications.join(' · ')}`
        : '';
    setStatusBanner(`${outcome.summaryMessage}${notesText}`);
  };

  const handleEnterTrainingGround = (override?: {
    activityId?: string;
    drillType?: TrainingMinigameDrillType;
    durationMinutes?: TrainingDurationMinutes;
    intensity?: TrainingIntensity;
  }) => {
    if (isRetired || !todayDay || !todayWeek) return;
    if (todayDay.status === 'completed' || isTodayMatchDay) {
      setStatusBanner(
        isTodayMatchDay
          ? `Today is Match Day (${todayDay.dayName}, ${todayDay.dateLabel}) — play your scheduled match!`
          : `${todayDay.dayName}'s session is already completed. Press Advance Day to move to the next calendar day.`
      );
      return;
    }

    const activeInjury = save.development?.condition?.activeInjury ?? null;
    const injuryRestriction = getTrainingRestrictionForInjury(activeInjury);
    if (!injuryRestriction.canTrainPitch) {
      setStatusBanner(
        injuryRestriction.reason ??
          'Medical staff have restricted pitch training during injury rehabilitation. Visit Club Medical Centre.'
      );
      return;
    }

    const chosenActId =
      override?.activityId ??
      selectedActivity?.id ??
      todayDay.scheduledActivityId ??
      allPositionActivities[0]?.id;
    if (!chosenActId) return;

    const actObj = getTrainingActivityById(chosenActId);
    const drillType =
      override?.drillType ??
      getTrainingGroundDrillTypeForCategory(actObj?.category ?? selectedCategory, pos);

    const requestedIntensity = override?.intensity ?? selectedIntensity;
    const safeIntensity: TrainingIntensity = injuryRestriction.allowedIntensities.includes(
      requestedIntensity
    )
      ? requestedIntensity
      : injuryRestriction.allowedIntensities[injuryRestriction.allowedIntensities.length - 1] ??
        'light';

    setTrainingLaunch({
      drillType,
      activityId: chosenActId,
      durationMinutes: override?.durationMinutes ?? selectedDuration,
      intensity: safeIntensity,
      calendarDay: {
        weekNumber: todayWeek.weekNumber,
        dayIndex: todayDay.dayIndex,
      },
    });
  };

  const handleRunTrainingSession = () => {
    handleEnterTrainingGround();
  };

  const handleCompleteTrainingGround = (minigameFeedback: TrainingMinigameFeedback) => {
    if (isRetired || !trainingLaunch) {
      setTrainingLaunch(null);
      return;
    }
    const outcome = applyCareerTrainingSessionToSave(save, {
      activityId: trainingLaunch.activityId,
      durationMinutes: trainingLaunch.durationMinutes,
      intensity: trainingLaunch.intensity,
      minigameFeedback,
      calendarDay: trainingLaunch.calendarDay,
      advanceActiveDay: false,
    });
    setLatestResult(outcome.result);
    setTrainingLaunch(null);
    onUpdateSave?.(outcome.save);
    setStatusBanner(
      `${getTrainingGroundDrillLabel(minigameFeedback.drillType)} completed (${minigameFeedback.performanceGrade} · ${minigameFeedback.successfulAttempts}/${minigameFeedback.totalAttempts}). Press Advance Day when ready to move to the next day.`
    );
  };

  const handleRunRecovery = (recoveryKind: RecoverySessionKind) => {
    if (isRetired || !todayDay || !todayWeek) return;
    if (todayDay.status === 'completed' || isTodayMatchDay) {
      setStatusBanner(
        isTodayMatchDay
          ? 'Today is Match Day — play your fixture before scheduling recovery.'
          : `${todayDay.dayName}'s activity is already completed. Press Advance Day to continue.`
      );
      return;
    }
    const outcome = applyCareerRestRecoveryToSave(save, {
      recoveryKind,
      calendarDay: {
        weekNumber: todayWeek.weekNumber,
        dayIndex: todayDay.dayIndex,
      },
      advanceActiveDay: false,
    });
    setLatestResult(outcome.result);
    onUpdateSave?.(outcome.save);
    setStatusBanner(
      `${outcome.result.activityName} completed for ${todayDay.dayName}. Press Advance Day to continue.`
    );
  };

  const handleSleepChoice = (choice: SleepChoiceKind) => {
    if (isRetired) return;
    const outcome = performCareerSleepAction(save, choice);
    onUpdateSave?.(outcome.save);
    setStatusBanner(outcome.message);
  };

  const handleClubRecoveryFacility = (facility: ClubRecoveryFacilityKind) => {
    if (isRetired) return;
    const outcome = performClubRecoveryFacilityAction(save, facility);
    onUpdateSave?.(outcome.save);
    setStatusBanner(outcome.message);
  };

  const handleOpenWorldActivity = (activity: OpenWorldActivityKind) => {
    if (isRetired) return;
    const outcome = performOpenWorldFatigueActivity(save, activity);
    onUpdateSave?.(outcome.save);
    setStatusBanner(outcome.message);
  };

  const handleMedicalRehab = (activityId: MedicalRehabActivityKind) => {
    if (isRetired) return;
    const outcome = applyCareerMedicalRehabToSave(save, activityId);
    onUpdateSave?.(outcome.save);
    setStatusBanner(outcome.summary);
  };

  const handleSkipScheduledTraining = (reason: TrainingAbsenceReason) => {
    if (isRetired || !todayDay || !todayWeek) return;
    if (todayDay.status === 'completed' || isTodayMatchDay) return;
    const outcome = skipScheduledCareerTrainingDay(save, {
      reason,
      calendarDay: {
        weekNumber: todayWeek.weekNumber,
        dayIndex: todayDay.dayIndex,
      },
      advanceActiveDay: false,
    });
    onUpdateSave?.(outcome.save);
    setStatusBanner(outcome.message);
  };

  // Calendar handlers (browsing weeks never mutates currentWeekNumber or activeDayIndex)
  const handleNavigateWeek = (targetWeek: number) => {
    const clampedWeek = Math.max(1, targetWeek);
    if (!save.calendar?.weeks.some((w) => w.weekNumber === clampedWeek)) {
      const updated = ensureCareerCalendarWeek(save, clampedWeek);
      onUpdateSave?.(updated);
    }
    setViewedWeekNumber(clampedWeek);
  };

  const handleChangeCalendarDayType = (
    weekNumber: number,
    dayIndex: number,
    activityType: 'training' | 'rest',
    activityId?: string
  ) => {
    if (isRetired) return;
    const updated = updateCareerCalendarDay(save, {
      weekNumber,
      dayIndex,
      activityType,
      activityId,
    });
    onUpdateSave?.(updated);
  };

  // Contract & Transfer handlers
  const handleRequestRenewal = () => {
    if (isRetired) return;
    const updated = requestCareerContractRenewalOffer(save);
    onUpdateSave?.(updated);
    setStatusBanner('Your agent requested an updated contract renewal proposal from the club board.');
  };

  const handleAcceptRenewal = () => {
    if (isRetired) return;
    const updated = acceptCareerContractRenewal(save);
    onUpdateSave?.(updated);
    if (updated.contract) {
      setStatusBanner(
        `Contract renewal signed with ${updated.contract.clubName} (${formatEuroCurrency(
          updated.contract.weeklySalary
        )}/wk until ${updated.contract.expiryDate}).`
      );
    }
  };

  const handleRejectRenewal = () => {
    if (isRetired) return;
    const updated = rejectCareerContractRenewal(save);
    onUpdateSave?.(updated);
    setStatusBanner('Contract renewal offer declined.');
  };

  const handleAcceptTransfer = (offerClubId: string) => {
    if (isRetired) return;
    const offer = (save.transferOffers ?? []).find(
      (o) => o.clubId === offerClubId || o.offerId === offerClubId
    );
    if (offer) {
      const gate = evaluateTransferCompletionGate({
        offer,
        clubId: save.clubId,
        leagueId: save.leagueId,
        matchesRemainingUntilExpiry: save.contract?.matchesRemainingUntilExpiry ?? 20,
        weekNumber: save.calendar?.currentWeekNumber ?? 1,
        dayIndex: save.calendar?.activeDayIndex ?? 0,
        seasonLabel: save.seasonLabel,
      });
      if (!gate.canSign) {
        setStatusBanner(gate.reason);
        return;
      }
    }
    const updated = acceptCareerTransferOffer(save, offerClubId);
    onUpdateSave?.(updated);
    if (offer && updated.clubId === offer.clubId) {
      setStatusBanner(
        `Transfer completed! You have signed for ${offer.clubName} (${offer.leagueName}) on ${formatEuroCurrency(
          offer.proposedWeeklySalary
        )}/wk as ${offer.expectedSquadRole}.`
      );
    }
  };

  const handleProgressTransferStage = (
    offerIdOrClubId: string,
    action: 'engage_agent' | 'submit_to_club' | 'bridge_counter_fee'
  ) => {
    if (isRetired) return;
    const outcome = progressCareerTransferStage(save, offerIdOrClubId, action);
    onUpdateSave?.(outcome.save);
    setStatusBanner(outcome.message);
  };

  const handleRejectTransfer = (offerClubId: string) => {
    if (isRetired) return;
    const updated = rejectCareerTransferOffer(save, offerClubId);
    onUpdateSave?.(updated);
    setStatusBanner('Transfer offer declined — scouting cooldown applied.');
  };

  const handleRequestTransferList = () => {
    if (isRetired) return;
    const outcome = requestCareerTransferListing(save);
    onUpdateSave?.(outcome.save);
    setStatusBanner(outcome.message);
  };

  const handleConfirmTerminateContract = () => {
    if (isRetired) return;
    const outcome = terminateCareerContractToFreeAgent(save);
    setConfirmTerminateContract(false);
    onUpdateSave?.(outcome.save);
    setStatusBanner(outcome.message);
  };

  const handleSubmitNegotiation = () => {
    if (!negotiationModal || isRetired) return;
    const res = negotiateCareerContractOffer(
      save,
      {
        kind: negotiationModal.kind,
        offerIdOrClubId: negotiationModal.offerIdOrClubId,
      },
      {
        proposedWeeklySalary: negotiationModal.salary,
        proposedDurationYears: negotiationModal.durationYears,
        requestedSquadRole: negotiationModal.squadRole,
        requestedSigningBonus: negotiationModal.signingBonus,
        requestedReleaseClause: negotiationModal.releaseClause,
      },
      negotiationModal.round
    );
    onUpdateSave?.(res.save);
    const keepCurrentSalary = res.outcome.outcome === 'refused';
    setNegotiationModal({
      ...negotiationModal,
      salary: keepCurrentSalary ? negotiationModal.salary : res.outcome.agreedSalary,
      durationYears: keepCurrentSalary ? negotiationModal.durationYears : res.outcome.agreedDurationYears,
      squadRole: keepCurrentSalary ? negotiationModal.squadRole : res.outcome.agreedSquadRole,
      signingBonus: keepCurrentSalary
        ? negotiationModal.signingBonus
        : (res.outcome.agreedSigningBonus ?? negotiationModal.signingBonus),
      releaseClause: keepCurrentSalary
        ? negotiationModal.releaseClause
        : (res.outcome.agreedReleaseClause ?? negotiationModal.releaseClause),
      round: negotiationModal.round + 1,
      lastOutcome: res.outcome,
    });
    if (res.outcome.outcome === 'accepted') {
      setStatusBanner(
        `Terms agreed with ${negotiationModal.clubName}: ${formatEuroCurrency(res.outcome.agreedSalary)}/wk (${res.outcome.agreedDurationYears}y · ${res.outcome.agreedSquadRole}). Click Accept to sign.`
      );
    } else if (res.outcome.outcome === 'rejected' || res.outcome.withdrawn) {
      setStatusBanner(
        `${negotiationModal.clubName} ended contract talks: ${res.outcome.clubResponseNote}`
      );
    }
  };

  const handleResolveEventChoice = (
    eventId: string,
    choiceId: string,
    choiceLabel: string
  ) => {
    if (isRetired) return;
    const res = resolveCareerEventChoice(save, eventId, choiceId);
    onUpdateSave?.(res.save);
    if (res.resolved) {
      if (res.resolvedEvent) {
        setResolvedEventOutcome({
          event: res.resolvedEvent,
          choiceLabel,
          message: res.message,
          appliedLabels: res.appliedLabels,
        });
      }
      setStatusBanner(
        res.appliedLabels.length > 0
          ? `${res.message} (${res.appliedLabels.join(' · ')})`
          : res.message
      );
    }
  };

  const handleDismissEventPopup = (eventId: string) => {
    const updated = dismissCareerEventPopup(save, eventId);
    onUpdateSave?.(updated);
  };

  const handleContinueAfterEventOutcome = () => {
    setResolvedEventOutcome(null);
  };

  const handleMarkWorldNewsRead = () => {
    const updated = markWorldNewsAsRead(save);
    onUpdateSave?.(updated);
  };

  // International Call-Up handlers
  const handleAcceptCallUp = () => {
    if (isRetired) return;
    const callUp = save.international?.activeCallUp;
    const updated = acceptCareerInternationalCallUp(save);
    onUpdateSave?.(updated);
    if (callUp) {
      setStatusBanner(
        `International call-up accepted! You have joined the ${callUp.nationalTeamName} squad (${callUp.selectedRole}) for ${callUp.competitionName} vs ${callUp.opponentName} on Week ${callUp.windowWeekNumber}.`
      );
    }
  };

  const handleDeclineCallUp = () => {
    if (isRetired) return;
    const callUp = save.international?.activeCallUp;
    const updated = declineCareerInternationalCallUp(save);
    onUpdateSave?.(updated);
    if (callUp) {
      setStatusBanner(`You declined the ${callUp.nationalTeamName} international call-up.`);
    }
  };

  // Phase 10: Life, Relationships, Lifestyle Shop, Press Conference & National Camp handlers
  const [pressFeedback, setPressFeedback] = useState<PressAnswerFeedback | null>(null);
  const activePressSession = save.life?.press.activeSession ?? null;

  const handleBuyLifestyleItem = (itemId: string) => {
    if (isRetired) return;
    const res = purchaseCareerLifestyleItem(save, itemId);
    onUpdateSave?.(res.save);
    setStatusBanner(res.message);
  };

  const handleSellLifestyleItem = (itemId: string) => {
    if (isRetired) return;
    const res = sellCareerLifestyleItem(save, itemId);
    onUpdateSave?.(res.save);
    setStatusBanner(res.message);
  };

  const handleTogglePropertyRental = (itemId: string) => {
    if (isRetired) return;
    const res = toggleCareerPropertyRental(save, itemId);
    onUpdateSave?.(res.save);
    setStatusBanner(res.message);
  };

  const handlePerformLifeAction = (action: LifeSocialActionKind, targetId?: string) => {
    if (isRetired) return;
    const res = performCareerLifeAction(save, action, targetId);
    onUpdateSave?.(res.save);
    setStatusBanner(res.message);
  };

  const handleScheduleMediaInterview = () => {
    if (isRetired) return;
    const res = triggerScheduledMediaInterview(save);
    onUpdateSave?.(res.save);
    setPressFeedback(null);
    setStatusBanner(res.message);
  };

  const handleAnswerPressOption = (
    sessionId: string,
    questionId: string,
    optionId: string,
    label: string,
    tone: PressResponseTone
  ) => {
    const res = answerCareerPressQuestion(save, sessionId, questionId, optionId);
    if (res.answered) {
      onUpdateSave?.(res.save);
      setPressFeedback({
        questionId,
        headline: res.headline ?? 'Media reacts to player statement',
        reaction: res.reaction ?? 'Journalists noted your response.',
        appliedLabels: res.appliedLabels,
        chosenLabel: label,
        tone,
      });
    }
  };

  const handleCompletePressConference = (sessionId: string) => {
    const updated = dismissCareerPressConference(save, sessionId);
    onUpdateSave?.(updated);
    setPressFeedback(null);
    setStatusBanner('Press conference concluded and archived in Life & People.');
  };

  const handleNationalCampTraining = () => {
    if (isRetired) return;
    const res = runNationalTeamCampTraining(save);
    onUpdateSave?.(res.save);
    setStatusBanner(res.message);
  };

  const nationalEligibility = useMemo(
    () => getNationalTeamEligibility(player.nationality),
    [player.nationality]
  );

  const nationalTeamMeta = useMemo(
    () =>
      nationalEligibility.nationalTeam
        ? nationalTeamToClubMeta(nationalEligibility.nationalTeam)
        : null,
    [nationalEligibility.nationalTeam]
  );

  const nationalTeamVisual = useMemo(
    () =>
      nationalTeamMeta
        ? clubToVisualMeta(realClubToClubDefinition(nationalTeamMeta), 'home')
        : null,
    [nationalTeamMeta]
  );

  const activeCallUp = intl?.activeCallUp ?? null;
  const callUpOpponentDef = useMemo(
    () =>
      activeCallUp ? findNationalTeamById(activeCallUp.opponentNationalTeamId) : null,
    [activeCallUp]
  );
  const callUpOpponentVisual = useMemo(
    () =>
      callUpOpponentDef
        ? clubToVisualMeta(
            realClubToClubDefinition(nationalTeamToClubMeta(callUpOpponentDef)),
            'home'
          )
        : null,
    [callUpOpponentDef]
  );

  const activeTransferOffers = useMemo(
    () => (save.transferOffers ?? []).filter((o) => o.status === 'pending'),
    [save.transferOffers]
  );

  // Phase 7: Combined Career Records, Legacy Summary & Retirement Eligibility
  const combinedRecords = useMemo(
    () =>
      computeCombinedCareerRecords({
        clubStats: stats,
        international: intl,
        legacy,
      }),
    [stats, intl, legacy]
  );

  const legacySummary = useMemo(
    () =>
      computeCareerLegacySummary({
        player,
        clubStats: stats,
        clubStints: save.clubStints ?? [],
        recentMatches: save.recentMatches,
        international: intl,
        legacy,
      }),
    [player, stats, save.clubStints, save.recentMatches, intl, legacy]
  );

  const retirementEligibility = useMemo(
    () =>
      evaluateRetirementEligibility({
        player,
        development: dev,
        clubStats: stats,
        international: intl,
        legacy,
        contract: save.contract,
      }),
    [player, dev, stats, intl, legacy, save.contract]
  );

  const handleCompleteSeason = () => {
    if (isRetired) return;
    const outcome = completeCareerSeasonAndStartNext(save);
    onUpdateSave?.(outcome.save);
    if (outcome.save.leagueId) {
      setInspectedLeagueId(outcome.save.leagueId);
    }
    if (outcome.pyramidReport) {
      setEndOfSeasonModal({
        report: outcome.pyramidReport,
        completedSeason: outcome.completedSeason,
        trophiesWon: outcome.trophiesWon,
        individualAwardsWon: outcome.individualAwardsWon,
        ceremoniesReport: outcome.ceremoniesReport,
      });
    }
    const wonTrophyNames = outcome.trophiesWon.map((t) => t.trophyName);
    const wonAwardNames = outcome.individualAwardsWon.map((a) => a.awardName);
    const honoursCount = wonTrophyNames.length + wonAwardNames.length;
    const divisionNote = outcome.completedSeason.promotionRelegationNote
      ? ` ${outcome.completedSeason.promotionRelegationNote}`
      : '';
    setStatusBanner(
      honoursCount > 0
        ? `Season ${outcome.completedSeason.seasonLabel} completed! Earned ${honoursCount} honour(s): ${[
            ...wonTrophyNames,
            ...wonAwardNames,
          ].join(', ')}.${divisionNote} Now entering Season ${outcome.save.seasonLabel} (Age ${outcome.save.player.age}).`
        : `Season ${outcome.completedSeason.seasonLabel} archived (${outcome.completedSeason.appearances} apps).${divisionNote} Now entering Season ${outcome.save.seasonLabel} (Age ${outcome.save.player.age}).`
    );
  };

  const handleAttendAwardCeremony = (
    ceremonyId: AwardCeremonyId,
    speechTone: AwardSpeechTone,
    seasonLabel: string
  ) => {
    const res = attendCareerAwardCeremony(save, ceremonyId, speechTone, seasonLabel);
    onUpdateSave?.(res.save);
    if (res.ceremony) {
      const boostText =
        res.sportingRepGain > 0 || res.popularityGain > 0
          ? ` (+${res.sportingRepGain} Rep, +${res.popularityGain} Pop)`
          : '';
      const awardNote =
        res.newlyEarnedCount > 0
          ? ` · ${res.newlyEarnedCount} gala honour(s) added to cabinet`
          : '';
      setStatusBanner(
        `${res.ceremony.ceremonyName}: Attendance & ${speechTone} reaction recorded${boostText}${awardNote}.`
      );
    }
  };

  const handleConfirmRetirePlayer = () => {
    const outcome = retireCareerPlayer(save);
    setConfirmRetirement(false);
    if (!outcome.retired) {
      setStatusBanner(outcome.reason ?? 'Not yet eligible to retire.');
      return;
    }
    onUpdateSave?.(outcome.save);
    setStatusBanner(
      `${player.fullName} has officially announced retirement at age ${outcome.save.player.age}! Final Career Report and Legacy Profile preserved offline.`
    );
  };

  return (
    <div
      data-testid="player-career-dashboard"
      className="absolute inset-0 z-30 flex flex-col overflow-hidden"
    >
      <StadiumMenuBackdrop />

      <Suspense
        fallback={
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
            <div className="rounded-2xl border border-white/10 bg-slate-900/90 px-5 py-3 text-xs font-bold uppercase tracking-widest text-emerald-300">
              Loading...
            </div>
          </div>
        }
      >
      {endOfSeasonModal && (
        <EndOfSeasonSummaryModal
          report={endOfSeasonModal.report}
          userClubId={save.clubId ?? null}
          userClubName={club?.name ?? null}
          userCountryId={league?.pyramidCountryId ?? null}
          completedSeason={endOfSeasonModal.completedSeason}
          trophiesWon={endOfSeasonModal.trophiesWon}
          individualAwardsWon={endOfSeasonModal.individualAwardsWon}
          ceremoniesReport={endOfSeasonModal.ceremoniesReport ?? legacy?.latestAwardCeremonies ?? null}
          onOpenAwardCeremonies={(ceremonyId) => {
            const seasonLbl =
              endOfSeasonModal.completedSeason?.seasonLabel ??
              endOfSeasonModal.report.seasonLabel;
            setEndOfSeasonModal(null);
            setAwardsCeremonyModal({
              seasonLabel: seasonLbl,
              initialCeremonyId: ceremonyId ?? null,
            });
          }}
          onClose={() => setEndOfSeasonModal(null)}
        />
      )}

      {awardsCeremonyModal && (() => {
        const targetReport =
          (legacy?.latestAwardCeremonies?.seasonLabel === awardsCeremonyModal.seasonLabel
            ? legacy.latestAwardCeremonies
            : null) ??
          legacy?.seasonHistory.find(
            (s) => s.seasonLabel === awardsCeremonyModal.seasonLabel
          )?.seasonAwardCeremonies ??
          legacy?.latestAwardCeremonies ??
          null;
        if (!targetReport) return null;
        const playerClubMeta = findOfflineClubById(player.clubId);
        return (
          <AwardsCeremonyModal
            report={targetReport}
            initialCeremonyId={awardsCeremonyModal.initialCeremonyId}
            playerAppearance={{
              playerId: player.id,
              name: player.fullName,
              skinTone: player.skinTone,
              hairColor: player.hairColor,
              heightCm: player.heightCm ?? 180,
              position: player.primaryPosition,
              age: player.age,
              clubPrimaryColor: playerClubMeta?.badge.primary,
              clubAccentColor: playerClubMeta?.badge.accent,
            }}
            onAttendCeremony={handleAttendAwardCeremony}
            onClose={() => setAwardsCeremonyModal(null)}
          />
        );
      })()}

      {trainingLaunch && (
        <PlayerCareerTrainingGround
          save={save}
          drillType={trainingLaunch.drillType}
          activityId={trainingLaunch.activityId}
          durationMinutes={trainingLaunch.durationMinutes}
          intensity={trainingLaunch.intensity}
          onCompleteTrainingGround={handleCompleteTrainingGround}
          onClose={() => setTrainingLaunch(null)}
        />
      )}

      {openWorldOpen && !trainingLaunch && (
        <OpenWorldView
          save={save}
          onUpdateSave={(nextSave) => {
            onUpdateSave?.(nextSave);
          }}
          onOpenPhone={() => setPhoneOpen(true)}
          onExitOpenWorld={() => setOpenWorldOpen(false)}
          onLaunchTraining={() => {
            setOpenWorldOpen(false);
            handleEnterTrainingGround();
          }}
          onPlayMatch={() => {
            setOpenWorldOpen(false);
            onPlayNextMatch();
          }}
          onOpenDashboardTab={(tab) => {
            setOpenWorldOpen(false);
            setActiveNavTab(tab);
          }}
          phoneOpen={phoneOpen}
        />
      )}

      {!trainingLaunch &&
        !negotiationModal &&
        !confirmRetirement &&
        !confirmTerminateContract &&
        !isRetired &&
        activePressSession && (
          <PlayerCareerPressConferenceModal
            session={activePressSession}
            lastFeedback={pressFeedback}
            mediaRelationship={save.life?.reputationProfile.mediaRelationship ?? 50}
            reputation={save.life?.reputationProfile.reputation ?? economyState.reputation}
            onSelectOption={handleAnswerPressOption}
            onNextQuestion={() => setPressFeedback(null)}
            onCompleteSession={handleCompletePressConference}
          />
        )}

      {!trainingLaunch &&
        !negotiationModal &&
        !confirmRetirement &&
        !confirmTerminateContract &&
        !isRetired &&
        !activePressSession &&
        (resolvedEventOutcome !== null || activePopupEvent !== null) && (
          <PlayerCareerEventPopup
            event={activePopupEvent}
            resolvedOutcome={resolvedEventOutcome}
            queueTotal={pendingEventPopupQueue.length}
            isRetired={isRetired}
            onSelectChoice={handleResolveEventChoice}
            onDismissInfo={handleDismissEventPopup}
            onContinueAfterOutcome={handleContinueAfterEventOutcome}
          />
        )}

      <div
        className={`relative z-10 flex-1 overflow-y-auto overflow-x-hidden ${
          openWorldOpen ? 'hidden' : ''
        }`}
      >
        <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-4 px-3 py-3 sm:px-6 sm:py-5 pb-10">
          {/* Top Navigation Bar */}
          <header className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="pc-dashboard-home-btn"
                onClick={onBackToCareerHome}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-[#3b5272] bg-gradient-to-b from-[#25354c] to-[#131e2e] px-3 py-2 font-display text-base font-extrabold tracking-wider text-white shadow-[0_4px_0_#09101a] hover:brightness-110 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4 text-sky-300 shrink-0" />
                <span>CAREER HOME</span>
              </button>

              <button
                type="button"
                data-testid="pc-dashboard-menu-btn"
                onClick={onBackToMainMenu}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/18 bg-[#0b182e]/90 px-3 py-2 font-display text-base font-extrabold tracking-wider text-slate-200 hover:bg-[#13294b] hover:text-white cursor-pointer"
              >
                <Home className="h-4 w-4 text-slate-300 shrink-0" />
                <span>MAIN MENU</span>
              </button>

              <button
                type="button"
                data-testid="pc-open-world-btn"
                onClick={() => setOpenWorldOpen(true)}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-emerald-300/80 bg-gradient-to-b from-[#16a34a] to-[#0f766e] px-3.5 py-2 font-display text-base font-extrabold tracking-wider text-white shadow-[0_4px_0_#064e3b] hover:brightness-110 active:scale-95 transition cursor-pointer"
              >
                <Compass className="h-4 w-4 text-emerald-100 shrink-0" />
                <span>EXPLORE CITY</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <span
                data-testid="pc-dashboard-condition-pill"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider tabular-nums ${getConditionBadgeClasses(
                  conditionStatus.tone
                )}`}
              >
                <HeartPulse className="h-3.5 w-3.5 shrink-0" />
                <span>
                  FIT {dev.fitness}% · {conditionStatus.label}
                </span>
              </span>

              <button
                type="button"
                data-testid="pc-dashboard-salary-pill"
                onClick={() => setActiveNavTab('finance')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 font-clock text-xs font-black uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/25 tabular-nums cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {formatEuroCurrency(economyState.walletBalance)} ·{' '}
                  {save.contract && !economyState.isFreeAgent
                    ? `${formatEuroCurrency(save.contract.weeklySalary)}/wk`
                    : 'Free Agent'}
                </span>
              </button>

              <button
                type="button"
                data-testid="pc-dashboard-reputation-pill"
                onClick={() => setActiveNavTab('life')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 font-clock text-xs font-black uppercase tracking-wider text-amber-200 hover:bg-amber-500/25 tabular-nums cursor-pointer"
              >
                <Award className="h-3.5 w-3.5 shrink-0" />
                <span>
                  REP {save.life?.reputationProfile.reputation ?? economyState.reputation} · POP{' '}
                  {save.life?.reputationProfile.publicPopularity ?? economyState.reputation} · MEDIA{' '}
                  {save.life?.reputationProfile.mediaRelationship ?? 50}
                </span>
              </button>

              <span
                data-testid="pc-dashboard-trust-pill"
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 font-clock text-xs font-black uppercase tracking-wider text-sky-200 tabular-nums"
              >
                <UserCheck className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {economyState.isFreeAgent
                    ? `REP ${economyState.reputation}`
                    : `TRUST ${economyState.managerTrust}%`}
                </span>
              </span>

              <span
                data-testid="pc-dashboard-season"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-200"
              >
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span>Season {save.seasonLabel}</span>
              </span>

              <button
                type="button"
                data-testid="pc-dashboard-settings-btn"
                onClick={() => {
                  setPendingDifficultyChange(null);
                  setShowCareerSettingsModal(true);
                }}
                aria-label={`Career Settings (${activeDifficultyLabel} Difficulty)`}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/25 bg-[#122645]/95 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-white hover:border-sky-400 hover:bg-[#17325c] transition-colors cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                <span>Settings · {activeDifficultyLabel}</span>
              </button>
            </div>
          </header>

          {/* Structured Career Navigation Tabs */}
          <nav
            role="tablist"
            aria-label="Player Career sections"
            data-testid="pc-career-nav-tabs"
            className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border-2 border-white/20 bg-[#0b182e]/95 p-1.5 shadow-[0_10px_24px_rgba(4,12,28,0.55)]"
          >
            {CAREER_NAV_TABS.map((tab) => {
              const active = activeNavTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`pc-nav-${tab.id}`}
                  onClick={() => setActiveNavTab(tab.id)}
                  className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 font-display text-sm sm:text-base font-extrabold uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'border-2 border-amber-300/80 bg-gradient-to-b from-[#2b8dff] to-[#1060e3] text-white shadow-[0_3px_0_#0a2658]'
                      : 'border border-white/10 bg-[#091529]/75 text-slate-300 hover:bg-[#13294b] hover:text-white'
                  }`}
                >
                  {tab.id === 'overview' && <Home className="h-4 w-4 shrink-0" />}
                  {tab.id === 'world_news' && <Globe className="h-4 w-4 shrink-0" />}
                  {tab.id === 'calendar' && <Calendar className="h-4 w-4 shrink-0" />}
                  {tab.id === 'fixtures' && <ListOrdered className="h-4 w-4 shrink-0" />}
                  {tab.id === 'league_table' && <Table2 className="h-4 w-4 shrink-0" />}
                  {tab.id === 'european' && <Trophy className="h-4 w-4 shrink-0 text-amber-300" />}
                  {tab.id === 'player_stats' && <BarChart3 className="h-4 w-4 shrink-0" />}
                  {tab.id === 'club' && <Briefcase className="h-4 w-4 shrink-0" />}
                  {tab.id === 'life' && <Heart className="h-4 w-4 shrink-0" />}
                  {tab.id === 'lifestyle' && <Gem className="h-4 w-4 shrink-0" />}
                  {tab.id === 'finance' && <Wallet className="h-4 w-4 shrink-0" />}
                  {tab.id === 'career_stats' && <Trophy className="h-4 w-4 shrink-0" />}
                  <span>
                    {tab.label}
                    {tab.id === 'world_news' && worldNewsState.unreadCount > 0
                      ? ` (${worldNewsState.unreadCount})`
                      : ''}
                  </span>
                </button>
              );
            })}
          </nav>

          {statusBanner && (
            <div
              data-testid="pc-dashboard-status-banner"
              className="flex items-center justify-between gap-3 rounded-2xl border-2 border-emerald-400/55 bg-emerald-500/20 px-4 py-3 text-xs sm:text-sm font-bold text-emerald-100 shadow-lg"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
                <span>{statusBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="text-xs font-extrabold uppercase tracking-wider text-emerald-200 hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* RETIREMENT SUMMARY & FINAL CAREER REPORT SHOWCASE (Displayed when player has retired) */}
          {activeNavTab === 'overview' && isRetired && retirementReport && (
            <section
              data-testid="pc-retirement-summary-report"
              className="overflow-hidden rounded-[22px] border-[3px] border-amber-300/90 bg-gradient-to-b from-[#17233b] via-[#0d1c34] to-[#091529] shadow-[0_22px_54px_rgba(4,12,28,0.82)] ring-2 ring-amber-400/60"
            >
              <div
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6"
                style={{
                  background: 'linear-gradient(180deg, #f59e0b 0%, #b45309 100%)',
                  borderBottom: '2px solid rgba(120, 53, 15, 0.7)',
                }}
              >
                <div className="flex items-center gap-2.5">
                  <Trophy className="h-6 w-6 text-amber-100 shrink-0" />
                  <div>
                    <span className="block text-[10px] font-extrabold uppercase tracking-[0.16em] text-amber-100">
                      OFFICIAL FINAL CAREER REPORT · PRESERVED OFFLINE
                    </span>
                    <h2
                      className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-white leading-none"
                      style={{ textShadow: '0 2px 0 #78350f' }}
                    >
                      RETIRED FOOTBALLER LEGACY SUMMARY
                    </h2>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    data-testid="pc-retirement-legacy-tier"
                    className="rounded-xl border border-white/40 bg-black/30 px-3 py-1 font-display text-sm font-extrabold uppercase tracking-wider text-amber-200"
                  >
                    {retirementReport.legacyTier}
                  </span>
                  <span className="rounded-xl border border-white/30 bg-black/25 px-3 py-1 font-clock text-xs font-black text-white tabular-nums">
                    Legacy Score {retirementReport.legacyScore}
                  </span>
                </div>
              </div>

              <div className="p-4 sm:p-6 space-y-5">
                <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4">
                  <p
                    data-testid="pc-retirement-statement"
                    className="text-sm sm:text-base font-bold text-amber-100 leading-relaxed"
                  >
                    {retirementReport.retirementStatement}
                  </p>
                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div className="rounded-xl border border-white/12 bg-[#091529]/90 p-2.5 text-center">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Retirement Age
                      </span>
                      <span
                        data-testid="pc-retirement-age"
                        className="font-clock text-2xl font-black text-white tabular-nums"
                      >
                        {retirementReport.retirementAge}
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/12 bg-[#091529]/90 p-2.5 text-center">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Final Overall
                      </span>
                      <span
                        data-testid="pc-retirement-final-ovr"
                        className="font-clock text-2xl font-black text-sky-300 tabular-nums"
                      >
                        {retirementReport.finalOverallRating} OVR
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/12 bg-[#091529]/90 p-2.5 text-center">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Peak Overall
                      </span>
                      <span
                        data-testid="pc-retirement-peak-ovr"
                        className="font-clock text-2xl font-black text-amber-300 tabular-nums"
                      >
                        {retirementReport.peakOverallRating} OVR
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/12 bg-[#091529]/90 p-2.5 text-center">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Career Trophies
                      </span>
                      <span className="font-clock text-2xl font-black text-emerald-300 tabular-nums">
                        {retirementReport.careerRecords.totals.trophies}
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/12 bg-[#091529]/90 p-2.5 text-center">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Individual Awards
                      </span>
                      <span className="font-clock text-2xl font-black text-amber-200 tabular-nums">
                        {retirementReport.careerRecords.totals.individualAwards}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Career Highlights & Full Timeline */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-2.5">
                    <h3 className="font-display text-lg font-extrabold tracking-wider text-amber-300 uppercase">
                      Career Highlights & Milestones
                    </h3>
                    <ul
                      data-testid="pc-retirement-highlights"
                      className="space-y-1.5 text-xs font-semibold text-slate-200"
                    >
                      {retirementReport.careerHighlights.map((hl, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0 mt-0.5" />
                          <span>{hl}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-2.5">
                    <h3 className="font-display text-lg font-extrabold tracking-wider text-sky-300 uppercase">
                      Full Career Timeline
                    </h3>
                    <div
                      data-testid="pc-retirement-timeline"
                      className="space-y-2 max-h-[210px] overflow-y-auto pr-1"
                    >
                      {retirementReport.timeline.map((item, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-white/10 bg-[#0d1c34]/85 px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-white">
                              {item.title}
                            </span>
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                              {item.yearOrSeason}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] font-semibold text-slate-300">
                            {item.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Every Club Represented & International Career Summary */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7 rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-2.5">
                    <h3 className="font-display text-lg font-extrabold tracking-wider text-white uppercase">
                      Every Club Represented ({retirementReport.clubsRepresented.length})
                    </h3>
                    <div
                      data-testid="pc-retirement-clubs"
                      className="space-y-2"
                    >
                      {retirementReport.clubsRepresented.map((c, idx) => (
                        <div
                          key={`${c.clubId}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0d1c34]/85 px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-extrabold text-white">{c.clubName}</span>
                            <span className="ml-1.5 text-[11px] font-semibold text-slate-400">
                              ({c.leagueName}) · {c.joinedDate} – {c.departedDate ?? 'Retired'}
                            </span>
                          </div>
                          <span className="font-clock text-xs font-bold text-sky-200 tabular-nums">
                            {c.appearances} Apps · {c.goals}G · {c.assists}A · {c.cleanSheets} CS
                            {c.averageRating != null ? ` · ${c.averageRating.toFixed(1)} Avg` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-5 rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-2">
                    <h3 className="font-display text-lg font-extrabold tracking-wider text-emerald-300 uppercase">
                      International Career Summary
                    </h3>
                    <p className="text-xs font-bold text-white">
                      {retirementReport.internationalSummary.nationalTeamName ?? player.nationality}
                    </p>
                    <p className="font-clock text-xs font-bold text-slate-200 tabular-nums">
                      {retirementReport.internationalSummary.caps} Caps ·{' '}
                      {retirementReport.internationalSummary.goals} Goals ·{' '}
                      {retirementReport.internationalSummary.assists} Assists ·{' '}
                      {retirementReport.internationalSummary.cleanSheets} Clean Sheets ·{' '}
                      {retirementReport.internationalSummary.trophiesWon} Trophies
                    </p>
                    {retirementReport.internationalSummary.firstCapDate && (
                      <p className="text-[11px] font-semibold text-slate-400">
                        Debut: {retirementReport.internationalSummary.firstCapDate} vs{' '}
                        {retirementReport.internationalSummary.firstCapOpponent}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Hero Row: Player Profile + Next Match CTA */}
          {activeNavTab === 'overview' && (
          <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Player & Club Profile Card (7 cols) */}
            <section className="lg:col-span-7 overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34]/96 shadow-[0_18px_44px_rgba(4,12,28,0.68)] ring-2 ring-[#2563eb]/50">
              <div
                className="flex items-center justify-between gap-2 px-4 py-3 sm:px-5"
                style={{
                  background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                  borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
                }}
              >
                <h1
                  className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none"
                  style={{ textShadow: '0 2px 0 #0a2658' }}
                >
                  PLAYER CAREER HUB
                </h1>
                {save.expectedSquadRole && (
                  <span
                    data-testid="pc-dashboard-role-badge"
                    className={`rounded-lg border px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${getSquadRoleBadgeClass(
                      save.expectedSquadRole
                    )}`}
                  >
                    {save.expectedSquadRole}
                  </span>
                )}
              </div>

              <div className="p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="rounded-2xl border border-white/15 bg-gradient-to-b from-[#13294b] to-[#0a1830] p-1.5 shrink-0">
                    <CreatedPlayerAvatar
                      shirtNumber={player.shirtNumber}
                      skinTone={player.skinTone}
                      hairColor={player.hairColor}
                      isGoalkeeper={isGk}
                      heightCm={player.heightCm ?? 180}
                      className="h-[112px] w-[112px]"
                    />
                  </div>

                  <div className="min-w-0 flex-1 text-center sm:text-left">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                      <span
                        data-testid="pc-dashboard-position"
                        className="rounded bg-sky-400/20 border border-sky-400/40 px-2 py-0.5 text-xs font-extrabold text-sky-200"
                      >
                        {player.primaryPosition}
                      </span>
                      {player.secondaryPositions[0] && (
                        <span className="rounded bg-white/10 border border-white/15 px-2 py-0.5 text-xs font-bold text-slate-200">
                          {player.secondaryPositions[0]}
                        </span>
                      )}
                      {archetypeMeta && (
                        <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                          {archetypeMeta.name}
                        </span>
                      )}
                      {ovrGainSinceStart > 0 && (
                        <span
                          data-testid="pc-dashboard-ovr-gain"
                          className="rounded bg-emerald-500/25 border border-emerald-400/45 px-2 py-0.5 font-clock text-xs font-black text-emerald-200 tabular-nums"
                        >
                          +{ovrGainSinceStart} OVR
                        </span>
                      )}
                    </div>

                    <h2
                      data-testid="pc-dashboard-player-name"
                      className="mt-1 truncate font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-white leading-tight"
                    >
                      {player.fullName}
                    </h2>

                    <p className="mt-0.5 text-xs sm:text-sm font-semibold text-slate-300">
                      {player.nationality} · Age {player.age}
                      {player.heightCm
                        ? ` · ${player.heightCm} cm (${formatHeightImperial(player.heightCm)})`
                        : ''}
                      {' · '}
                      {player.preferredFoot} Foot
                    </p>

                    <p className="mt-0.5 text-xs font-semibold text-slate-400">
                      {posMeta.name} · Shirt #{player.shirtNumber}
                    </p>
                  </div>

                  {/* OVR & POT Rating Badges */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="flex flex-col items-center">
                      <span className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        OVR
                      </span>
                      <span
                        data-testid="pc-dashboard-ovr"
                        className={`rounded-2xl px-3.5 py-2 font-clock text-4xl font-black leading-none tabular-nums shadow ${getRatingColorClass(
                          player.overall
                        )}`}
                      >
                        {player.overall}
                      </span>
                      <span className="mt-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-300">
                        {getRatingTierLabel(player.overall)}
                      </span>
                    </div>

                    <div className="flex flex-col items-center">
                      <span className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                        POTENTIAL
                      </span>
                      <span
                        data-testid="pc-dashboard-potential"
                        className="rounded-2xl border-2 border-amber-400/55 bg-gradient-to-b from-amber-500/30 to-amber-600/15 px-3 py-2 font-clock text-3xl font-black leading-none text-amber-200 tabular-nums shadow"
                      >
                        {dev.potential}
                      </span>
                      <span className="mt-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-200/80 tabular-nums">
                        {overallDevProgressPct}% Dev
                      </span>
                    </div>
                  </div>
                </div>

                {/* Condition & Development Progress Strip */}
                <div
                  data-testid="pc-dashboard-condition-strip"
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-2xl border border-white/15 bg-[#091529] p-3"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold uppercase tracking-wider text-slate-400">
                        Fitness Condition
                      </span>
                      <span
                        data-testid="pc-dashboard-fitness-val"
                        className="font-clock font-black text-emerald-300 tabular-nums"
                      >
                        {dev.fitness}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all ${
                          dev.fitness >= 80
                            ? 'bg-emerald-400'
                            : dev.fitness >= 65
                              ? 'bg-amber-400'
                              : 'bg-rose-400'
                        }`}
                        style={{ width: `${dev.fitness}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold uppercase tracking-wider text-slate-400">
                        Accumulated Fatigue
                      </span>
                      <span
                        data-testid="pc-dashboard-fatigue-val"
                        className="font-clock font-black text-amber-300 tabular-nums"
                      >
                        {dev.fatigue}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all ${
                          dev.fatigue <= 28
                            ? 'bg-sky-400'
                            : dev.fatigue <= 55
                              ? 'bg-amber-400'
                              : 'bg-rose-500'
                        }`}
                        style={{ width: `${dev.fatigue}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold uppercase tracking-wider text-slate-400">
                        Development Progress
                      </span>
                      <span
                        data-testid="pc-dashboard-dev-progress-val"
                        className="font-clock font-black text-sky-300 tabular-nums"
                      >
                        {overallDevProgressPct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-400 to-amber-300 transition-all"
                        style={{ width: `${overallDevProgressPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Current Club / Free Agent Strip */}
                {club && clubVisual ? (
                  <div
                    data-testid="pc-dashboard-club-card"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#091529] p-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <TeamCrest team="blue" visual={clubVisual} size={44} className="shrink-0" />
                      <div className="min-w-0">
                        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                          Current Club · Contract {save.contract?.status ?? 'Active'}
                          {economyState.isTransferListed ? ' · TRANSFER LISTED' : ''}
                        </span>
                        <h3
                          data-testid="pc-dashboard-club-name"
                          className="truncate font-display text-xl font-extrabold text-white leading-tight"
                        >
                          {club.name}
                        </h3>
                        <p className="truncate text-xs font-semibold text-slate-300">
                          {league?.name} · {club.country} · Manager Trust {economyState.managerTrust}% ({getManagerTrustTier(economyState.managerTrust)})
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {clubRep && (
                        <div className="text-right">
                          <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                            Reputation
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-300">
                            <Star className="h-3.5 w-3.5 fill-amber-300" />
                            {clubRep.label}
                          </span>
                        </div>
                      )}
                      <div className="text-center rounded-xl border border-white/12 bg-[#102342] px-2.5 py-1">
                        <span className="block text-[9px] font-extrabold uppercase text-slate-400">
                          Club OVR
                        </span>
                        <span className="font-clock text-lg font-black text-white tabular-nums">
                          {club.ratings.overall}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    data-testid="pc-dashboard-freeagent-strip"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/45 bg-amber-500/12 p-3"
                  >
                    <div>
                      <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                        Free Agent Status · €0/wk Salary
                      </span>
                      <h3 className="font-display text-xl font-extrabold text-white leading-tight">
                        Unattached Free Agent
                      </h3>
                      <p className="text-xs font-semibold text-slate-300">
                        Reputation {economyState.reputation}/100 ({getReputationTierLabel(economyState.reputation)}) · {activeTransferOffers.length} Club Offer(s)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveNavTab('club')}
                      className="min-h-[44px] rounded-xl border border-amber-300/60 bg-amber-400 px-3.5 py-2 font-display text-sm font-extrabold uppercase tracking-wider text-slate-950 cursor-pointer hover:brightness-105"
                    >
                      Review Offers
                    </button>
                  </div>
                )}

                {/* 6 Core Attribute Chips + Expandable Full Attributes */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {summaryAttrs.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-white/12 bg-[#091529] px-2 py-2 text-center"
                    >
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        {item.label}
                      </span>
                      <span className="font-clock text-xl font-black text-white tabular-nums">
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  data-testid="pc-dashboard-toggle-attrs-btn"
                  onClick={() => setShowAttributes((v) => !v)}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#091529]/90 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-sky-200 hover:bg-[#112545] cursor-pointer"
                >
                  <span>
                    {showAttributes
                      ? 'Hide Full Attributes & Growth Progress'
                      : 'View Full Attributes & Growth Progress'}
                  </span>
                  {showAttributes ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>

                {showAttributes && player.detailedAttributes && (
                  <div
                    data-testid="pc-dashboard-full-attributes"
                    className="rounded-2xl border border-white/12 bg-[#091529] p-3.5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 text-[11px] font-semibold text-slate-300">
                      <span>
                        Showing live ratings, career growth deltas, and sub-point training progress toward next +1 upgrade.
                      </span>
                      <span className="font-clock font-bold text-emerald-300 tabular-nums">
                        {dev.totalAttributeUpgrades} Total Attribute Upgrades
                      </span>
                    </div>

                    {player.detailedAttributes.kind === 'goalkeeper' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {GOALKEEPER_ATTRIBUTE_KEYS.map((key) => {
                          const val =
                            player.detailedAttributes?.kind === 'goalkeeper'
                              ? player.detailedAttributes[key]
                              : 60;
                          const def = ATTRIBUTE_DEFINITIONS[key];
                          const growth = getAttrGrowthDelta(key);
                          const subProg = Math.round(dev.attributeProgress[key] ?? 0);
                          return (
                            <div
                              key={key}
                              data-testid={`pc-attr-row-${key}`}
                              className="rounded-xl border border-white/8 bg-[#0d1c34]/70 p-2.5 space-y-1"
                            >
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-200">{def.label}</span>
                                <div className="flex items-center gap-1.5">
                                  {growth > 0 && (
                                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.2 font-clock text-[10px] font-black text-emerald-300 tabular-nums">
                                      +{growth}
                                    </span>
                                  )}
                                  <span className="font-clock text-[10px] font-bold text-sky-300/80 tabular-nums">
                                    {subProg}%
                                  </span>
                                  <span
                                    data-testid={`pc-attr-val-${key}`}
                                    className="font-clock font-black text-white tabular-nums"
                                  >
                                    {val}
                                  </span>
                                </div>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                                <div
                                  className={`h-full rounded-full ${getBarColorClass(val)}`}
                                  style={{ width: `${val}%` }}
                                />
                              </div>
                              <div className="h-1 w-full overflow-hidden rounded-full bg-white/5">
                                <div
                                  className="h-full rounded-full bg-amber-400/80 transition-all"
                                  style={{ width: `${subProg}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {OUTFIELD_ATTRIBUTE_GROUPS.map((group) => (
                          <div key={group.id} className="space-y-2">
                            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                              {group.label}
                            </h4>
                            {group.keys.map((key) => {
                              const val =
                                player.detailedAttributes?.kind === 'outfield'
                                  ? player.detailedAttributes[key]
                                  : 60;
                              const def = ATTRIBUTE_DEFINITIONS[key];
                              const isPriority = prioritySet.has(key);
                              const growth = getAttrGrowthDelta(key);
                              const subProg = Math.round(dev.attributeProgress[key] ?? 0);
                              return (
                                <div
                                  key={key}
                                  data-testid={`pc-attr-row-${key}`}
                                  className="space-y-0.5"
                                >
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span
                                      className={
                                        isPriority
                                          ? 'font-extrabold text-white'
                                          : 'font-semibold text-slate-300'
                                      }
                                    >
                                      {def.label}
                                      {isPriority ? ' ★' : ''}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      {growth > 0 && (
                                        <span className="rounded bg-emerald-500/20 px-1 py-0.2 font-clock text-[10px] font-black text-emerald-300 tabular-nums">
                                          +{growth}
                                        </span>
                                      )}
                                      <span className="font-clock text-[10px] font-semibold text-sky-300/75 tabular-nums">
                                        {subProg}%
                                      </span>
                                      <span
                                        data-testid={`pc-attr-val-${key}`}
                                        className="font-clock font-black text-white tabular-nums"
                                      >
                                        {val}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                                    <div
                                      className={`h-full rounded-full ${getBarColorClass(val)}`}
                                      style={{ width: `${val}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Next Match Card (5 cols) */}
            <section className="lg:col-span-5 flex flex-col justify-between overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34]/96 shadow-[0_18px_44px_rgba(4,12,28,0.68)] ring-2 ring-[#2563eb]/50">
              <div
                className="px-4 py-3 sm:px-5 flex items-center justify-between"
                style={{
                  background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                  borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
                }}
              >
                <div className="flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-amber-300 shrink-0" />
                  <h2
                    className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none"
                    style={{ textShadow: '0 2px 0 #0a2658' }}
                  >
                    NEXT MATCH
                  </h2>
                </div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-sky-100">
                  Match #{stats.appearances + 1}
                </span>
              </div>

              <div className="flex-1 p-4 sm:p-5 flex flex-col justify-between gap-4">
                {club && clubVisual && nextOpponent && oppVisual ? (
                  <>
                    <div className="text-center">
                      <span className="inline-block rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-sky-200">
                        {league?.name ?? 'Club Match'} · {club.stadium}
                      </span>
                    </div>

                    {/* Home vs Away Crest Matchup */}
                    <div className="grid grid-cols-3 items-center gap-2 rounded-2xl border border-white/14 bg-[#091529] p-4">
                      <div className="flex flex-col items-center text-center gap-1.5">
                        <TeamCrest team="blue" visual={clubVisual} size={58} />
                        <span className="font-display text-base sm:text-lg font-extrabold text-white leading-tight">
                          {club.shortName}
                        </span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-clock text-xs font-black text-sky-200 tabular-nums">
                          OVR {club.ratings.overall}
                        </span>
                      </div>

                      <div className="flex flex-col items-center text-center">
                        <span className="font-display text-2xl sm:text-3xl font-extrabold tracking-widest text-amber-300">
                          VS
                        </span>
                        <span className="mt-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          Player-Locked
                        </span>
                      </div>

                      <div className="flex flex-col items-center text-center gap-1.5">
                        <TeamCrest team="red" visual={oppVisual} size={58} />
                        <span className="font-display text-base sm:text-lg font-extrabold text-white leading-tight">
                          {nextOpponent.shortName}
                        </span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-clock text-xs font-black text-rose-200 tabular-nums">
                          OVR {nextOpponent.ratings.overall}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#091529]/80 px-3.5 py-2.5 text-xs font-semibold text-slate-300 leading-relaxed space-y-1">
                      <div className="flex items-center justify-between text-sky-200 font-extrabold uppercase tracking-wider text-[11px]">
                        <span className="flex items-center gap-1.5">
                          <Shield className="h-3.5 w-3.5 shrink-0" />
                          <span>Matchday Briefing</span>
                        </span>
                        <span className="font-clock tabular-nums text-emerald-300">
                          FIT {dev.fitness}% · FAT {dev.fatigue}%
                        </span>
                      </div>
                      <p>{conditionStatus.advice}</p>
                    </div>

                    {isRetired ? (
                      <div
                        data-testid="pc-dashboard-retired-match-locked"
                        className="rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-3 text-center"
                      >
                        <p className="font-display text-lg font-extrabold tracking-wider text-amber-200">
                          RETIRED · MATCHDAY SCHEDULE CLOSED
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-amber-100/80">
                          Your career is archived in the Final Career Report above.
                        </p>
                      </div>
                    ) : isTodayMatchDay && todayDay ? (
                      <div
                        data-testid="pc-overview-matchday-ready"
                        className="space-y-2.5"
                      >
                        <div className="rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3.5 py-2 text-center text-xs font-bold text-emerald-100">
                          Match Day Reached: {todayDay.dayName}, {todayDay.dateLabel} · Week{' '}
                          {todayWeek?.weekNumber}
                        </div>
                        <button
                          type="button"
                          data-testid="pc-overview-matchday-play-btn"
                          onClick={() => {
                            if (todayDay.fixture?.isInternational) {
                              (onPlayInternationalMatch ?? onPlayNextMatch)();
                            } else {
                              onPlayNextMatch();
                            }
                          }}
                          className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-5 py-3 font-display text-2xl sm:text-[28px] font-extrabold tracking-wider text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.55),0_4px_0_#0b4512,0_8px_18px_rgba(0,0,0,0.35)] hover:brightness-105 active:translate-y-0.5 transition-transform cursor-pointer"
                          style={{ textShadow: '0 2px 0 #0a4410' }}
                        >
                          <Play className="h-6 w-6 fill-white shrink-0" />
                          <span>PLAY MATCH</span>
                        </button>
                      </div>
                    ) : (
                      <div
                        data-testid="pc-overview-calendar-prompt"
                        className="space-y-2.5"
                      >
                        {todayDay && (
                          <div className="rounded-xl border border-sky-400/35 bg-[#091529] px-3.5 py-2.5 text-center text-xs font-semibold text-slate-200">
                            <span className="block font-extrabold uppercase tracking-wider text-amber-300">
                              Today: {todayDay.dayName}, {todayDay.dateLabel}
                            </span>
                            <span className="mt-0.5 block text-slate-300">
                              Advance calendar days to reach your scheduled Matchday.
                            </span>
                          </div>
                        )}
                        <button
                          type="button"
                          data-testid="pc-overview-open-calendar-btn"
                          onClick={() => setActiveNavTab('calendar')}
                          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-300/80 bg-gradient-to-b from-amber-400 to-amber-600 px-5 py-2.5 font-display text-xl font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_4px_0_#78350f] hover:brightness-105 active:translate-y-0.5 transition-transform cursor-pointer"
                        >
                          <Calendar className="h-5 w-5 shrink-0" />
                          <span>Open Calendar · Advance Day</span>
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div
                    data-testid="pc-overview-freeagent-panel"
                    className="flex-1 flex flex-col justify-between gap-4 py-2"
                  >
                    <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-center space-y-2">
                      <span className="inline-block rounded bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950">
                        FREE AGENCY HUB
                      </span>
                      <h3 className="font-display text-2xl font-extrabold text-white">
                        Awaiting Your Next Club
                      </h3>
                      <p className="text-xs font-semibold text-slate-300 leading-relaxed">
                        Without a club contract, matchdays are paused and your weekly salary is €0. Stay sharp in individual training, advance calendar days, and sign one of {activeTransferOffers.length} incoming offer(s).
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      <button
                        type="button"
                        data-testid="pc-freeagent-browse-offers-btn"
                        onClick={() => setActiveNavTab('club')}
                        className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-4 py-2 font-display text-lg font-extrabold tracking-wider text-white shadow-[0_3px_0_#0b4512] hover:brightness-105 cursor-pointer"
                      >
                        <Briefcase className="h-5 w-5 shrink-0" />
                        <span>FREE AGENT OFFERS ({activeTransferOffers.length})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveNavTab('calendar')}
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-300/80 bg-gradient-to-b from-amber-400 to-amber-600 px-4 py-2 font-display text-lg font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_3px_0_#78350f] hover:brightness-105 cursor-pointer"
                      >
                        <Calendar className="h-5 w-5 shrink-0" />
                        <span>Advance Day in Calendar</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Connected Player Condition, Fatigue, Recovery, Sleep & Attendance Panel */}
          <PlayerCareerConditionPanel
            save={save}
            isRetired={isRetired}
            onSleepChoice={handleSleepChoice}
            onClubRecovery={handleClubRecoveryFacility}
            onOpenWorldActivity={handleOpenWorldActivity}
            onMedicalRehab={handleMedicalRehab}
            conditionNotice={statusBanner}
          />

          {/* Overview Season Snapshot: League Standings & League Leaders */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section
              data-testid="pc-overview-league-snapshot"
              className="lg:col-span-6 overflow-hidden rounded-2xl border-2 border-white/20 bg-[#0b182e]/95 p-4 shadow-[0_14px_34px_rgba(4,12,28,0.58)] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                    {league?.name ?? 'League'} · Matchweek {userLeagueSnapshot.leagueState.currentRound}/
                    {userLeagueSnapshot.leagueState.totalRounds}
                  </span>
                  <h2 className="font-display text-lg font-extrabold tracking-wider text-white">
                    STANDINGS SNAPSHOT
                  </h2>
                </div>
                <button
                  type="button"
                  data-testid="pc-overview-open-table-btn"
                  onClick={() => setActiveNavTab('league_table')}
                  className="min-h-[38px] rounded-xl border border-sky-400/50 bg-sky-500/20 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-100 hover:bg-sky-500/30 cursor-pointer"
                >
                  Full League Table
                </button>
              </div>

              {userLeagueSnapshot.userRow && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/45 bg-amber-500/12 px-3 py-2.5 text-xs">
                  <span className="font-extrabold text-amber-200">
                    Your Club Rank: #{userLeagueSnapshot.userRow.position} {userLeagueSnapshot.userRow.club.name}
                  </span>
                  <span className="font-clock font-black text-white tabular-nums">
                    {userLeagueSnapshot.userRow.played}P · {userLeagueSnapshot.userRow.won}W{' '}
                    {userLeagueSnapshot.userRow.drawn}D {userLeagueSnapshot.userRow.lost}L · GD{' '}
                    {userLeagueSnapshot.userRow.gd >= 0 ? '+' : ''}
                    {userLeagueSnapshot.userRow.gd} · {userLeagueSnapshot.userRow.points} Pts
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                {userLeagueSnapshot.standings.slice(0, 4).map((row) => (
                  <div
                    key={row.club.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-1.5 text-xs ${
                      row.isUserClub
                        ? 'border-amber-300/55 bg-amber-500/12 text-amber-100'
                        : 'border-white/10 bg-[#091529] text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-clock w-5 text-center font-black tabular-nums text-sky-300">
                        {row.position}
                      </span>
                      <span className="truncate font-bold">{row.club.name}</span>
                    </div>
                    <span className="font-clock font-black tabular-nums shrink-0">
                      {row.played}P · {row.points} Pts
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section
              data-testid="pc-overview-leaders-snapshot"
              className="lg:col-span-6 overflow-hidden rounded-2xl border-2 border-white/20 bg-[#0b182e]/95 p-4 shadow-[0_14px_34px_rgba(4,12,28,0.58)] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                    {league?.name ?? 'League'} · Season {save.seasonLabel}
                  </span>
                  <h2 className="font-display text-lg font-extrabold tracking-wider text-white">
                    LEAGUE LEADERS
                  </h2>
                </div>
                <button
                  type="button"
                  data-testid="pc-overview-open-stats-btn"
                  onClick={() => setActiveNavTab('player_stats')}
                  className="min-h-[38px] rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-100 hover:bg-amber-500/30 cursor-pointer"
                >
                  All 9 Leaderboards
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                  <span className="block text-[10px] font-extrabold uppercase text-emerald-300">
                    Golden Boot
                  </span>
                  {userLeagueSnapshot.topScorer ? (
                    <>
                      <p className="mt-1 truncate text-xs font-extrabold text-white">
                        {userLeagueSnapshot.topScorer.player.playerName}
                      </p>
                      <p className="truncate text-[11px] font-semibold text-slate-400">
                        {userLeagueSnapshot.topScorer.player.clubName}
                      </p>
                      <p className="mt-1 font-clock text-lg font-black text-emerald-300 tabular-nums">
                        {userLeagueSnapshot.topScorer.formattedValue}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-xs font-semibold text-slate-400">Awaiting kickoff</p>
                  )}
                </div>

                <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                  <span className="block text-[10px] font-extrabold uppercase text-sky-300">
                    Playmaker
                  </span>
                  {userLeagueSnapshot.topAssists ? (
                    <>
                      <p className="mt-1 truncate text-xs font-extrabold text-white">
                        {userLeagueSnapshot.topAssists.player.playerName}
                      </p>
                      <p className="truncate text-[11px] font-semibold text-slate-400">
                        {userLeagueSnapshot.topAssists.player.clubName}
                      </p>
                      <p className="mt-1 font-clock text-lg font-black text-sky-300 tabular-nums">
                        {userLeagueSnapshot.topAssists.formattedValue}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-xs font-semibold text-slate-400">Awaiting kickoff</p>
                  )}
                </div>

                <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                  <span className="block text-[10px] font-extrabold uppercase text-amber-300">
                    Clean Sheets
                  </span>
                  {userLeagueSnapshot.topCleanSheet ? (
                    <>
                      <p className="mt-1 truncate text-xs font-extrabold text-white">
                        {userLeagueSnapshot.topCleanSheet.player.playerName}
                      </p>
                      <p className="truncate text-[11px] font-semibold text-slate-400">
                        {userLeagueSnapshot.topCleanSheet.player.clubName}
                      </p>
                      <p className="mt-1 font-clock text-lg font-black text-amber-300 tabular-nums">
                        {userLeagueSnapshot.topCleanSheet.formattedValue}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-xs font-semibold text-slate-400">Awaiting kickoff</p>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Overview World Football News Wire Strip */}
          {worldNewsState.articles.length > 0 && (
            <section
              data-testid="pc-overview-world-news-card"
              className="rounded-2xl border border-white/15 bg-[#0b182e]/95 px-4 py-4 sm:px-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-400 tabular-nums">
                    World Football News
                    <span aria-hidden="true"> · </span>
                    <span
                      className={
                        worldTransferWindow.isOpen ? 'text-emerald-300' : 'text-slate-300'
                      }
                    >
                      {worldTransferWindow.windowLabel}
                    </span>
                  </p>
                  <h2 className="font-display text-lg font-extrabold tracking-wide text-white">
                    LATEST HEADLINES ACROSS WORLD FOOTBALL
                  </h2>
                </div>
                <button
                  type="button"
                  data-testid="pc-overview-open-world-news-btn"
                  onClick={() => setActiveNavTab('world_news')}
                  className="min-h-[38px] rounded-xl border border-sky-400/45 bg-sky-500/15 px-3.5 py-1.5 text-xs font-bold text-sky-100 hover:bg-sky-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open World Football News ({worldNewsState.articles.length})
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1 border-t border-white/10">
                {worldNewsState.articles.slice(0, 3).map((article) => (
                  <button
                    key={article.id}
                    type="button"
                    onClick={() => setActiveNavTab('world_news')}
                    className="text-left space-y-1 group cursor-pointer"
                  >
                    <p className="text-[11px] font-semibold text-slate-400 tabular-nums">
                      <span className="text-sky-300">{article.category}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{article.competitionName}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{article.dateLabel}</span>
                    </p>
                    <p className="font-display text-sm font-bold text-white group-hover:text-sky-200 transition-colors leading-snug line-clamp-2">
                      {article.headline}
                    </p>
                    <p className="text-[11px] text-slate-300 line-clamp-2">{article.summary}</p>
                  </button>
                ))}
              </div>
            </section>
          )}
          </>
          )}

          {/* ===================================================================
              WEEKLY CAREER CALENDAR (MONDAY TO SUNDAY)
             =================================================================== */}
          {activeNavTab === 'calendar' && activeCalendarWeek && (
            <section
              data-testid="pc-weekly-calendar"
              className="overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34]/96 shadow-[0_18px_44px_rgba(4,12,28,0.68)] ring-2 ring-[#2563eb]/50"
            >
              <div
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5"
                style={{
                  background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                  borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
                }}
              >
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-5 w-5 text-amber-300 shrink-0" />
                  <div>
                    <h2
                      className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none"
                      style={{ textShadow: '0 2px 0 #0a2658' }}
                    >
                      WEEKLY CAREER CALENDAR
                    </h2>
                    <p
                      data-testid="pc-cal-week-label"
                      className="text-[11px] font-bold text-sky-100"
                    >
                      Week {activeCalendarWeek.weekNumber} · {activeCalendarWeek.weekRangeLabel}
                      {todayDay
                        ? ` · Current Day: ${todayDay.dayName}, ${todayDay.dateLabel}`
                        : ''}
                    </p>
                  </div>
                </div>

                {/* Central Calendar Controls: Advance Day (+1 Day) & Week Navigation */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {!isRetired && todayDay && (
                    isTodayMatchDay ? (
                      <button
                        type="button"
                        data-testid="pc-cal-matchday-play-header-btn"
                        onClick={() => {
                          if (todayDay.fixture?.isInternational) {
                            (onPlayInternationalMatch ?? onPlayNextMatch)();
                          } else {
                            onPlayNextMatch();
                          }
                        }}
                        className="flex min-h-[38px] items-center gap-1.5 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-3.5 py-1.5 font-display text-sm font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#0b4512] hover:brightness-105 cursor-pointer"
                      >
                        <Play className="h-4 w-4 fill-white" />
                        <span>Play Match Day</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="pc-cal-advance-day-btn"
                        onClick={handleAdvanceDay}
                        className="flex min-h-[38px] items-center gap-1.5 rounded-xl border-2 border-amber-300/80 bg-gradient-to-b from-amber-400 to-amber-600 px-3.5 py-1.5 font-display text-sm font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_3px_0_#78350f] hover:brightness-105 cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4 stroke-[3]" />
                        <span>Advance Day</span>
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    data-testid="pc-cal-prev-week"
                    disabled={activeCalendarWeek.weekNumber <= 1}
                    onClick={() => handleNavigateWeek(activeCalendarWeek.weekNumber - 1)}
                    className="flex min-h-[36px] items-center gap-1 rounded-xl border border-white/25 bg-[#091529]/85 px-2.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#13294b] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Prev Week</span>
                  </button>

                  {save.calendar &&
                    activeCalendarWeek.weekNumber !== save.calendar.currentWeekNumber && (
                      <button
                        type="button"
                        data-testid="pc-cal-current-week"
                        onClick={() => handleNavigateWeek(save.calendar!.currentWeekNumber)}
                        className="rounded-xl border border-amber-300/50 bg-amber-500/20 px-2.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                      >
                        Current (W{save.calendar.currentWeekNumber})
                      </button>
                    )}

                  <button
                    type="button"
                    data-testid="pc-cal-next-week"
                    onClick={() => handleNavigateWeek(activeCalendarWeek.weekNumber + 1)}
                    className="flex min-h-[36px] items-center gap-1 rounded-xl border border-white/25 bg-[#091529]/85 px-2.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#13294b] cursor-pointer"
                  >
                    <span>Next Week</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Match Day Notification Banner when Calendar arrives at Match Day */}
              {!isRetired && isTodayMatchDay && todayDay && (
                <div
                  data-testid="pc-matchday-notification"
                  className="mx-4 mt-4 sm:mx-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border-2 border-emerald-400/70 bg-gradient-to-r from-emerald-600/30 via-[#0d2838] to-[#0a1a33] px-4 py-3 shadow-lg"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-emerald-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950">
                        MATCH DAY NOTIFICATION
                      </span>
                      <span className="text-xs font-extrabold text-amber-200">
                        {todayDay.dayName}, {todayDay.dateLabel} · Week {todayWeek?.weekNumber}
                      </span>
                    </div>
                    <h3 className="font-display text-xl font-extrabold tracking-wide text-white">
                      {todayDay.fixture
                        ? todayDay.fixture.isInternational
                          ? `${todayDay.fixture.clubName} vs ${todayDay.fixture.opponentName}`
                          : `${club?.name ?? todayDay.fixture.clubName} vs ${todayDay.fixture.opponentName}`
                        : todayDay.title}
                    </h3>
                    <p className="text-xs font-semibold text-emerald-100/90">
                      {todayDay.fixture
                        ? `${todayDay.fixture.competitionName}${todayDay.fixture.stageLabel ? ` · ${todayDay.fixture.stageLabel}` : ''} · ${todayDay.fixture.stadium} (${todayDay.fixture.isHome ? 'Home' : 'Away'})`
                        : todayDay.subtitle}
                    </p>
                  </div>

                  <button
                    type="button"
                    data-testid="pc-matchday-play-btn"
                    onClick={() => {
                      if (todayDay.fixture?.isInternational) {
                        (onPlayInternationalMatch ?? onPlayNextMatch)();
                      } else {
                        onPlayNextMatch();
                      }
                    }}
                    className="flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-5 py-2 font-display text-lg font-extrabold tracking-wider text-white shadow-[0_3px_0_#0b4512] hover:brightness-105 cursor-pointer"
                  >
                    <Play className="h-5 w-5 fill-white shrink-0" />
                    <span>PLAY MATCH</span>
                  </button>
                </div>
              )}

              <div className="p-4 sm:p-5 space-y-4">
                {/* 7-Day Grid (Monday to Sunday) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  {activeCalendarWeek.days.map((day) => {
                    const isSelected = selectedCalendarDay?.dayIndex === day.dayIndex;
                    const isCurrentCareerDay =
                      activeCalendarWeek.weekNumber === save.calendar?.currentWeekNumber &&
                      day.dayIndex === save.calendar?.activeDayIndex;

                    const typeBadgeClass =
                      day.activityType === 'match'
                        ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                        : day.activityType === 'training'
                          ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                          : 'border-teal-400/50 bg-teal-500/20 text-teal-200';

                    return (
                      <button
                        key={day.dayIndex}
                        type="button"
                        data-testid={`pc-cal-day-${day.dayIndex}`}
                        onClick={() => setSelectedDayIndex(day.dayIndex)}
                        className={`flex flex-col justify-between rounded-2xl border-2 p-3 text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-amber-300 bg-gradient-to-b from-[#1a3a6c] to-[#0f2447] shadow-[0_0_18px_rgba(251,191,36,0.25)]'
                            : 'border-white/14 bg-[#091529] hover:border-sky-400/45 hover:bg-[#102342]'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-display text-lg font-extrabold tracking-wide text-white">
                              {day.dayCode}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400">
                              {day.dateLabel}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                                day.activityType === 'match' && day.fixture?.isInternational
                                  ? 'border-emerald-400/55 bg-emerald-500/25 text-emerald-200'
                                  : day.activityType === 'match' && day.fixture?.isEuropean
                                    ? day.fixture.europeanCompetitionId === 'ucl'
                                      ? 'border-blue-400/60 bg-blue-600/30 text-blue-100'
                                      : day.fixture.europeanCompetitionId === 'uel'
                                        ? 'border-orange-400/60 bg-orange-600/30 text-orange-100'
                                        : 'border-emerald-400/60 bg-emerald-600/30 text-emerald-100'
                                    : typeBadgeClass
                              }`}
                            >
                              {day.activityType === 'match'
                                ? day.fixture?.isInternational
                                  ? 'Intl Match'
                                  : day.fixture?.isEuropean
                                    ? day.fixture.europeanCompetitionId?.toUpperCase() ?? 'UEFA'
                                    : 'Matchday'
                                : day.activityType === 'training'
                                  ? 'Training'
                                  : 'Rest Day'}
                            </span>
                            {isCurrentCareerDay && (
                              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black uppercase text-slate-950">
                                Today
                              </span>
                            )}
                          </div>

                          <p className="line-clamp-2 text-xs font-extrabold text-white leading-snug pt-0.5">
                            {day.activityType === 'match' && day.fixture
                              ? `vs ${day.fixture.opponentCode}`
                              : day.title}
                          </p>
                        </div>

                        {/* Status / Completed Outcome Footer */}
                        <div className="mt-2.5 border-t border-white/10 pt-2">
                          {day.status === 'completed' ? (
                            day.completedMatch ? (
                              <span
                                data-testid={`pc-cal-day-result-${day.dayIndex}`}
                                className="inline-flex items-center gap-1 font-clock text-[11px] font-black text-emerald-300 tabular-nums"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                {day.completedMatch.result} {day.completedMatch.homeScore}–
                                {day.completedMatch.awayScore} (
                                {day.completedMatch.rating.toFixed(1)})
                              </span>
                            ) : (
                              <span
                                data-testid={`pc-cal-day-result-${day.dayIndex}`}
                                className="inline-flex items-center gap-1 font-clock text-[11px] font-black text-emerald-300"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                Done ({day.completedTraining?.qualityGrade ?? 'Rest'})
                              </span>
                            )
                          ) : (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Scheduled
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Day Detail Panel */}
                {selectedCalendarDay && (
                  <div
                    data-testid="pc-cal-selected-day-detail"
                    className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-white/16 bg-[#091529] p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-xl font-extrabold text-white">
                          {selectedCalendarDay.dayName} ({selectedCalendarDay.dateLabel})
                        </span>
                        <span className="rounded-lg border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-200">
                          {selectedCalendarDay.status === 'completed'
                            ? 'Completed Activity'
                            : 'Scheduled Activity'}
                        </span>
                        {selectedCalendarDay.fixture?.isInternational && (
                          <span
                            data-testid="pc-cal-intl-fixture-badge"
                            className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-200"
                          >
                            International Window
                          </span>
                        )}
                      </div>

                      {selectedCalendarDay.activityType === 'match' &&
                      selectedCalendarDay.fixture ? (
                        <p className="text-xs sm:text-sm font-semibold text-slate-200">
                          Week #{selectedCalendarDay.fixture.weekNumber}{' '}
                          {selectedCalendarDay.fixture.isInternational
                            ? 'International Fixture'
                            : 'Club Fixture'}
                          :{' '}
                          <strong className="text-white">
                            {selectedCalendarDay.fixture.isInternational
                              ? `${intl?.nationalTeamName ?? player.nationality} vs ${selectedCalendarDay.fixture.opponentName}`
                              : `${club?.name} vs ${selectedCalendarDay.fixture.opponentName}`}
                          </strong>{' '}
                          ({selectedCalendarDay.fixture.competitionName}
                          {selectedCalendarDay.fixture.stageLabel
                            ? ` · ${selectedCalendarDay.fixture.stageLabel}`
                            : ''}{' '}
                          · {selectedCalendarDay.fixture.stadium})
                          {selectedCalendarDay.completedMatch
                            ? ` — Final Score: ${selectedCalendarDay.completedMatch.result} ${selectedCalendarDay.completedMatch.homeScore}–${selectedCalendarDay.completedMatch.awayScore} · Match Rating ${selectedCalendarDay.completedMatch.rating.toFixed(1)}`
                            : ''}
                        </p>
                      ) : selectedCalendarDay.completedTraining ? (
                        <p className="text-xs sm:text-sm font-semibold text-slate-200">
                          Completed:{' '}
                          <strong className="text-white">
                            {selectedCalendarDay.completedTraining.activityName}
                          </strong>{' '}
                          ({selectedCalendarDay.completedTraining.qualityGrade} · Score{' '}
                          {selectedCalendarDay.completedTraining.qualityScore}) —{' '}
                          {selectedCalendarDay.subtitle}
                        </p>
                      ) : (
                        <p className="text-xs sm:text-sm font-semibold text-slate-300">
                          Planned:{' '}
                          <strong className="text-white">
                            {selectedCalendarDay.title}
                          </strong>{' '}
                          ({selectedCalendarDay.subtitle}). You can customize this day&apos;s
                          schedule between a training session or a recovery rest day below.
                        </p>
                      )}
                    </div>

                    {/* Interactive Schedule Customization & Today Action */}
                    {selectedCalendarDay.status === 'completed' && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span
                          data-testid="pc-cal-completed-lock-badge"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-2 text-xs font-extrabold text-emerald-200"
                        >
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>Completed ✓ — Press Advance Day to Continue</span>
                        </span>
                      </div>
                    )}
                    {selectedCalendarDay.status === 'scheduled' &&
                      selectedCalendarDay.activityType === 'match' && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            data-testid="pc-cal-play-scheduled-match-btn"
                            disabled={
                              !(
                                activeCalendarWeek.weekNumber === save.calendar?.currentWeekNumber &&
                                selectedCalendarDay.dayIndex === save.calendar?.activeDayIndex
                              )
                            }
                            onClick={() => {
                              if (selectedCalendarDay.fixture?.isInternational) {
                                (onPlayInternationalMatch ?? onPlayNextMatch)();
                              } else {
                                onPlayNextMatch();
                              }
                            }}
                            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-4 py-2 font-display text-base font-extrabold tracking-wider text-white shadow-[0_3px_0_#0b4512] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Play className="h-4 w-4 fill-white shrink-0" />
                            <span>
                              {selectedCalendarDay.fixture?.isInternational
                                ? 'PLAY INTERNATIONAL MATCH'
                                : 'PLAY CLUB MATCH'}
                            </span>
                          </button>
                        </div>
                      )}
                    {selectedCalendarDay.status === 'scheduled' &&
                      selectedCalendarDay.activityType !== 'match' && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            data-testid="pc-cal-day-activity-select"
                            value={
                              selectedCalendarDay.activityType === 'rest'
                                ? 'REST_DAY'
                                : selectedCalendarDay.scheduledActivityId ??
                                  allPositionActivities[0]?.id ??
                                  ''
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === 'REST_DAY') {
                                handleChangeCalendarDayType(
                                  activeCalendarWeek.weekNumber,
                                  selectedCalendarDay.dayIndex,
                                  'rest'
                                );
                              } else {
                                handleChangeCalendarDayType(
                                  activeCalendarWeek.weekNumber,
                                  selectedCalendarDay.dayIndex,
                                  'training',
                                  val
                                );
                              }
                            }}
                            className="rounded-xl border border-white/20 bg-[#0d1c34] px-3 py-2 text-xs font-bold text-white"
                          >
                            <option value="REST_DAY">Rest &amp; Recovery Day</option>
                            {allPositionActivities.map((act) => (
                              <option key={act.id} value={act.id}>
                                Drill: {act.name} ({act.defaultDuration}m)
                              </option>
                            ))}
                          </select>

                          {activeCalendarWeek.weekNumber === save.calendar?.currentWeekNumber &&
                          selectedCalendarDay.dayIndex === save.calendar?.activeDayIndex ? (
                            selectedCalendarDay.activityType === 'rest' ? (
                              <button
                                type="button"
                                data-testid="pc-cal-run-day-rest-btn"
                                onClick={() =>
                                  handleRunRecovery(
                                    selectedCalendarDay.scheduledRecoveryKind ?? 'full_rest'
                                  )
                                }
                                className="rounded-xl border border-teal-400/55 bg-teal-600/30 px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-teal-100 hover:bg-teal-600/45 cursor-pointer"
                              >
                                Complete Rest Day
                              </button>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  data-testid="pc-cal-enter-training-ground-btn"
                                  onClick={() => {
                                    const actId =
                                      selectedCalendarDay.scheduledActivityId ??
                                      selectedActivity?.id ??
                                      allPositionActivities[0]?.id;
                                    if (!actId) return;
                                    handleEnterTrainingGround({
                                      activityId: actId,
                                      drillType:
                                        selectedCalendarDay.minigameDrillType ?? undefined,
                                    });
                                  }}
                                  className="flex items-center gap-1.5 rounded-xl border border-amber-300/70 bg-gradient-to-b from-amber-500 to-amber-700 px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_2px_0_#451a03] hover:brightness-110 cursor-pointer"
                                >
                                  <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
                                  <span>Enter Training Ground</span>
                                </button>
                                <button
                                  type="button"
                                  data-testid="pc-cal-approved-rest-btn"
                                  onClick={() => handleSkipScheduledTraining('approved_rest')}
                                  className="rounded-xl border border-teal-400/45 bg-teal-600/20 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-teal-100 hover:bg-teal-600/35 cursor-pointer"
                                >
                                  Approved Rest
                                </button>
                                <button
                                  type="button"
                                  data-testid="pc-cal-skip-training-btn"
                                  onClick={() => handleSkipScheduledTraining('unexplained')}
                                  className="rounded-xl border border-rose-400/45 bg-rose-600/20 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-rose-100 hover:bg-rose-600/35 cursor-pointer"
                                >
                                  Skip Training
                                </button>
                              </div>
                            )
                          ) : (
                            <span className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-[11px] font-bold text-slate-400">
                              Advance Day to reach this session
                            </span>
                          )}
                        </div>
                      )}
                  </div>
                )}

                {selectedCalendarDay &&
                  selectedCalendarDay.status === 'scheduled' &&
                  selectedCalendarDay.activityType !== 'match' &&
                  activeCalendarWeek.weekNumber === save.calendar?.currentWeekNumber &&
                  selectedCalendarDay.dayIndex === save.calendar?.activeDayIndex &&
                  !isRetired && (
                    <div
                      data-testid="pc-cal-offpitch-strip"
                      className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-[#081529]/80 px-3.5 py-2.5"
                    >
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                        Optional Off-Pitch Time · {selectedCalendarDay.dateLabel}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          data-testid="pc-cal-quick-family-btn"
                          onClick={() => handlePerformLifeAction('family_call')}
                          className="min-h-[34px] rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-bold text-slate-100 hover:bg-white/15 cursor-pointer"
                        >
                          Call Family
                        </button>
                        <button
                          type="button"
                          data-testid="pc-cal-quick-team-btn"
                          onClick={() => handlePerformLifeAction('teammate_hangout')}
                          className="min-h-[34px] rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-bold text-slate-100 hover:bg-white/15 cursor-pointer"
                        >
                          Team Dinner
                        </button>
                        {save.player.age >= 18 && (
                          <button
                            type="button"
                            data-testid="pc-cal-quick-romance-btn"
                            onClick={() => {
                              const hasPartner = Boolean(save.life?.romance?.partner);
                              handlePerformLifeAction(hasPartner ? 'romance_date' : 'romance_meet');
                            }}
                            className="min-h-[34px] rounded-lg border border-amber-300/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-500/25 cursor-pointer"
                          >
                            {save.life?.romance?.partner ? 'Date Night' : 'Social Evening'}
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid="pc-cal-quick-interview-btn"
                          onClick={handleScheduleMediaInterview}
                          className="min-h-[34px] rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-100 hover:bg-sky-500/25 cursor-pointer"
                        >
                          Media Interview
                        </button>
                      </div>
                    </div>
                  )}
              </div>
            </section>
          )}

          {/* ===================================================================
              LEAGUE TABLES, FIXTURES & PLAYER STATS VIEWS
             =================================================================== */}
          {activeNavTab === 'fixtures' && (
            <PlayerCareerFixturesView
              seasonWorld={activeSeasonWorld}
              selectedLeagueId={inspectedLeagueId}
              onSelectLeague={handleSelectInspectedLeague}
              userClubId={save.clubId}
              userLeagueId={userLeagueId}
              seasonLabel={save.seasonLabel}
              currentWeekNumber={save.calendar?.currentWeekNumber ?? 1}
              onPlayMatch={onPlayNextMatch}
              isMatchDayReady={isTodayMatchDay}
              isRetired={isRetired}
            />
          )}

          {activeNavTab === 'league_table' && (
            <PlayerCareerLeagueTableView
              seasonWorld={activeSeasonWorld}
              selectedLeagueId={inspectedLeagueId}
              onSelectLeague={handleSelectInspectedLeague}
              userClubId={save.clubId}
              userLeagueId={userLeagueId}
              seasonLabel={save.seasonLabel}
            />
          )}

          {activeNavTab === 'european' && (
            <EuropeanCompetitionsView
              uefaWorld={activeUefaWorld}
              userClubId={save.clubId}
              seasonLabel={save.seasonLabel}
              currentWeekNumber={save.calendar?.currentWeekNumber ?? 1}
              onPlayMatch={onPlayNextMatch}
              isEuropeanMatchDayReady={Boolean(
                isTodayMatchDay &&
                  save.calendar?.weeks
                    .find((w) => w.weekNumber === save.calendar?.currentWeekNumber)
                    ?.days.find((d) => d.dayIndex === save.calendar?.activeDayIndex)?.fixture
                    ?.isEuropean
              )}
              isRetired={isRetired}
            />
          )}

          {activeNavTab === 'player_stats' && (
            <PlayerCareerStatsView
              seasonWorld={activeSeasonWorld}
              selectedLeagueId={inspectedLeagueId}
              onSelectLeague={handleSelectInspectedLeague}
              userPlayerId={player.id}
              userLeagueId={userLeagueId}
              seasonLabel={save.seasonLabel}
            />
          )}

          {activeNavTab === 'world_news' && (
            <PlayerCareerWorldNewsView
              worldNews={worldNewsState}
              userClubId={save.clubId}
              userLeagueId={save.leagueId}
              currentWeekNumber={save.calendar?.currentWeekNumber ?? 1}
              activeDayIndex={save.calendar?.activeDayIndex ?? 0}
              seasonLabel={save.seasonLabel}
              onMarkAllRead={handleMarkWorldNewsRead}
            />
          )}

          {activeNavTab === 'finance' && (
            <PlayerCareerFinanceView
              save={save}
              onUpdateSave={onUpdateSave}
              onNotify={(msg) => setStatusBanner(msg)}
            />
          )}

          {/* ===================================================================
              PHASE 4 + PHASE 5 MINIGAMES: TRAINING & PLAYER DEVELOPMENT HUB
             =================================================================== */}
          {activeNavTab === 'overview' && (
          <section
            data-testid="pc-training-hub"
            className="overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34]/96 shadow-[0_18px_44px_rgba(4,12,28,0.68)] ring-2 ring-[#2563eb]/50"
          >
            {/* Header Bar */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5"
              style={{
                background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
              }}
            >
              <div className="flex items-center gap-2.5">
                <Dumbbell className="h-5 w-5 text-amber-300 shrink-0" />
                <h2
                  className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none"
                  style={{ textShadow: '0 2px 0 #0a2658' }}
                >
                  TRAINING &amp; PLAYER DEVELOPMENT HUB
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg border border-white/25 bg-[#0a2558]/70 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-sky-100">
                  {posMeta.name} ({pos}) Program
                </span>
                <span
                  data-testid="pc-training-sessions-count"
                  className="rounded-lg border border-amber-300/45 bg-amber-500/20 px-2.5 py-1 font-clock text-[11px] font-black uppercase tracking-wider text-amber-200 tabular-nums"
                >
                  {dev.sessionsCompleted} Drills · Consistency {dev.consistency}%
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {/* Real 2D Engine Training Ground Launcher Bar */}
              <div
                data-testid="pc-interactive-minigames-bar"
                className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border-2 border-amber-400/45 bg-gradient-to-r from-[#162f59] via-[#102445] to-[#0a1830] p-3.5"
              >
                <div className="flex items-start sm:items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-300/50 bg-amber-500/20">
                    <Gamepad2 className="h-6 w-6 text-amber-300" />
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                      Real 2D Match-Engine Pitch · {todayDay ? `${todayDay.dayName} (${todayDay.dateLabel})` : 'Training Ground'}
                    </span>
                    <h3 className="font-display text-xl font-extrabold tracking-wide text-white leading-tight">
                      Playable 2D Training Ground
                    </h3>
                    <p className="text-xs font-semibold text-slate-300">
                      {isTodayCompleted
                        ? `${todayDay?.dayName}'s training or recovery session is completed. Press Advance Day in the calendar above to move to the next day.`
                        : isTodayMatchDay
                          ? 'Match Day active! Play your scheduled match before entering further Training Ground sessions.'
                          : isTodayRestDay
                            ? 'Today is scheduled as a Rest & Recovery Day. You can switch Today to Training on the calendar or press Advance Day to recover.'
                            : 'Select a category and activity below, then step onto the live 2D pitch for Shooting, Passing, Dribbling, Defending, or Goalkeeper drills.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="pc-launch-training-ground-btn"
                    disabled={isRetired || !isTodayTrainingAvailable || !selectedActivity}
                    onClick={() => handleEnterTrainingGround()}
                    className="flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-amber-300/75 bg-gradient-to-b from-amber-500 to-amber-700 px-4 py-2 font-display text-base font-extrabold tracking-wider text-white shadow-[0_3px_0_#451a03] hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Crosshair className="h-4 w-4 shrink-0" />
                    <span>
                      ENTER TRAINING GROUND (
                      {getTrainingGroundDrillLabel(
                        getTrainingGroundDrillTypeForCategory(selectedCategory, pos)
                      ).toUpperCase()}
                      )
                    </span>
                  </button>
                </div>
              </div>

              {/* Position-Prioritised & Cross-Training Category Tabs */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                    1. Select Training Category ({relevantCategories.length} Available for {pos})
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400">
                    Primary {posMeta.name} categories receive priority development weighting; secondary categories allow cross-training
                  </span>
                </div>

                <div
                  data-testid="pc-training-categories"
                  className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2"
                >
                  {relevantCategories.map((cat) => {
                    const isActive = cat.id === selectedCategory;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        data-testid={`pc-training-cat-${cat.id}`}
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`flex flex-col items-start justify-between rounded-xl border-2 p-3 text-left transition-all cursor-pointer ${
                          isActive
                            ? 'border-amber-300 bg-gradient-to-b from-[#1e437a] to-[#11284c] text-white shadow-[0_0_16px_rgba(251,191,36,0.25)]'
                            : 'border-white/14 bg-[#091529] text-slate-300 hover:border-sky-400/45 hover:bg-[#102342]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="font-display text-lg font-extrabold tracking-wide text-white">
                            {cat.label}
                          </span>
                          <div className="flex items-center gap-1">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                                cat.isPrimaryForPosition
                                  ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-200'
                                  : 'bg-purple-500/20 border border-purple-400/40 text-purple-200'
                              }`}
                            >
                              {cat.isPrimaryForPosition ? 'PRIMARY' : 'CROSS'}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 font-clock text-[10px] font-black uppercase ${
                                isActive
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-white/10 text-slate-300'
                              }`}
                            >
                              {cat.shortLabel}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[11px] font-medium text-slate-300/90">
                          {cat.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Main Training Split: Left = Activities & Session Setup (7 cols), Right = Results & Development Factors (5 cols) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Left Column: Activities + Duration/Intensity + Action Buttons */}
                <div className="lg:col-span-7 space-y-4">
                  {/* Activities List */}
                  <div className="space-y-2">
                    <span className="block text-xs font-extrabold uppercase tracking-wider text-sky-300">
                      2. Choose Training Activity
                    </span>

                    <div
                      data-testid="pc-training-activities"
                      className="grid grid-cols-1 gap-2.5"
                    >
                      {categoryActivities.map((act) => {
                        const isSelected = selectedActivity?.id === act.id;
                        const repEval = computeActivityRepetitionMultiplier(act.id, dev);
                        const actDrillType = getTrainingGroundDrillTypeForCategory(act.category, pos);
                        const pbRecord = dev.personalBests?.[actDrillType];
                        return (
                          <button
                            key={act.id}
                            type="button"
                            data-testid={`pc-training-activity-${act.id}`}
                            onClick={() => handleSelectActivity(act.id)}
                            className={`flex flex-col gap-2 rounded-2xl border-2 p-3.5 text-left transition-all cursor-pointer ${
                              isSelected
                                ? 'border-sky-300 bg-gradient-to-r from-[#163460] to-[#102546] shadow-[0_0_20px_rgba(56,189,248,0.2)]'
                                : 'border-white/12 bg-[#091529] hover:border-white/25 hover:bg-[#0e1f3a]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display text-xl font-extrabold tracking-wide text-white">
                                  {act.name}
                                </span>
                                {isSelected && (
                                  <span className="rounded bg-sky-400/25 border border-sky-300/50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-200">
                                    Selected
                                  </span>
                                )}
                                <span
                                  data-testid={`pc-activity-stimulus-${act.id}`}
                                  className={`rounded border px-1.5 py-0.5 font-clock text-[10px] font-black uppercase ${
                                    repEval.multiplier >= 0.99
                                      ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                                      : repEval.multiplier >= 0.75
                                        ? 'border-amber-400/45 bg-amber-500/20 text-amber-200'
                                        : 'border-rose-400/45 bg-rose-500/20 text-rose-200'
                                  }`}
                                >
                                  {Math.round(repEval.multiplier * 100)}% XP ({repEval.statusLabel})
                                </span>
                                {pbRecord && (
                                  <span className="rounded border border-amber-300/40 bg-amber-500/15 px-1.5 py-0.5 font-clock text-[10px] font-black text-amber-200">
                                    PB: {pbRecord.bestScore}/100
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Rec: {act.defaultDuration}m · {act.defaultIntensity}
                              </span>
                            </div>

                            <p className="text-xs font-medium text-slate-300">
                              {act.description}
                            </p>

                            {/* Target Attribute Chips with Current Value & Sub-Progress */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {act.attributes.map((key, idx) => {
                                const def = ATTRIBUTE_DEFINITIONS[key];
                                const curVal = getAttrRating(key);
                                const prog = Math.round(dev.attributeProgress[key] ?? 0);
                                const isPrimaryFocus = idx < 2;
                                return (
                                  <span
                                    key={key}
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold tabular-nums ${
                                      isPrimaryFocus
                                        ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                                        : 'border-white/12 bg-white/5 text-slate-200'
                                    }`}
                                  >
                                    <span>{def?.label ?? key}</span>
                                    <span className="font-clock font-black text-white">
                                      {curVal}
                                    </span>
                                    <span className="font-clock text-[10px] text-sky-300">
                                      ({prog}%)
                                    </span>
                                  </span>
                                );
                              })}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Session Duration & Intensity Controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-white/14 bg-[#091529] p-3.5">
                    {/* Duration */}
                    <div className="space-y-1.5">
                      <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-300">
                        <Clock className="h-3.5 w-3.5" />
                        <span>3. Session Duration</span>
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {TRAINING_DURATIONS.map((d) => {
                          const active = selectedDuration === d.minutes;
                          return (
                            <button
                              key={d.minutes}
                              type="button"
                              data-testid={`pc-training-duration-${d.minutes}`}
                              onClick={() => setSelectedDuration(d.minutes)}
                              className={`rounded-xl border px-2.5 py-2 text-center transition-all cursor-pointer ${
                                active
                                  ? 'border-sky-300 bg-sky-500/25 text-white font-extrabold'
                                  : 'border-white/12 bg-[#0d1c34] text-slate-300 hover:border-white/25'
                              }`}
                            >
                              <span className="block font-clock text-sm font-black tabular-nums">
                                {d.label}
                              </span>
                              <span className="block text-[10px] font-semibold text-slate-300">
                                {d.loadLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Intensity */}
                    <div className="space-y-1.5">
                      <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                        <Flame className="h-3.5 w-3.5" />
                        <span>4. Intensity Level</span>
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {TRAINING_INTENSITIES.map((item) => {
                          const active = selectedIntensity === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              data-testid={`pc-training-intensity-${item.id}`}
                              onClick={() => setSelectedIntensity(item.id)}
                              className={`rounded-xl border px-2.5 py-2 text-center transition-all cursor-pointer ${
                                active
                                  ? 'border-amber-300 bg-amber-500/25 text-white font-extrabold'
                                  : 'border-white/12 bg-[#0d1c34] text-slate-300 hover:border-white/25'
                              }`}
                            >
                              <span className="block font-display text-sm font-extrabold uppercase tracking-wider">
                                {item.label}
                              </span>
                              <span className="block truncate text-[10px] font-semibold text-slate-300">
                                {item.summary}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Primary Action Buttons: Run Training Drill + Rest & Recovery */}
                  <div className="space-y-2.5">
                    {matchEveAdvice.warningMessage && (
                      <div
                        data-testid="pc-training-matcheve-notice"
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                          matchEveAdvice.isMatchEveWarning
                            ? 'border-rose-400/50 bg-rose-500/15 text-rose-100'
                            : 'border-sky-400/40 bg-sky-500/15 text-sky-100'
                        }`}
                      >
                        <span>{matchEveAdvice.warningMessage}</span>
                        {matchEveAdvice.isMatchEveWarning && (
                          <button
                            type="button"
                            data-testid="pc-matcheve-apply-light-btn"
                            onClick={() => {
                              setSelectedDuration(30);
                              setSelectedIntensity('light');
                            }}
                            className="rounded-lg border border-amber-300/60 bg-amber-500/25 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-100 hover:bg-amber-500/35 cursor-pointer"
                          >
                            Switch to 30m Light Prep
                          </button>
                        )}
                      </div>
                    )}

                    {dev.sessionsSinceLastMatch >= 3 && (
                      <div
                        data-testid="pc-training-overtraining-notice"
                        className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200"
                      >
                        Coach Note: You have completed {dev.sessionsSinceLastMatch} consecutive sessions since your last match. Repetition diminishing returns are active — rotate drills, play your next match, or rest to peak again.
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <button
                        type="button"
                        data-testid="pc-run-training-btn"
                        onClick={handleRunTrainingSession}
                        disabled={isRetired || !selectedActivity || !isTodayTrainingAvailable}
                        className="sm:col-span-6 flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-4 py-2.5 font-display text-xl font-extrabold tracking-wider text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.5),0_4px_0_#0b4512] hover:brightness-105 active:translate-y-0.5 transition-transform cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        style={{ textShadow: '0 2px 0 #0a4410' }}
                      >
                        <Zap className="h-5 w-5 fill-white shrink-0" />
                        <span>
                          {isRetired
                            ? 'RETIRED'
                            : isTodayCompleted
                              ? 'TODAY COMPLETED · ADVANCE DAY'
                              : isTodayMatchDay
                                ? 'MATCH DAY ACTIVE'
                                : isTodayRestDay
                                  ? 'REST DAY SCHEDULED'
                                  : 'ENTER 2D TRAINING GROUND'}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-testid="pc-active-recovery-btn"
                        disabled={isRetired || isTodayCompleted || isTodayMatchDay}
                        onClick={() => handleRunRecovery('active_recovery')}
                        className="sm:col-span-3 flex min-h-[52px] flex-col items-center justify-center rounded-xl border-2 border-teal-400/55 bg-gradient-to-b from-[#175963] to-[#0d3740] px-3 py-2 text-white shadow-[0_4px_0_#072227] hover:brightness-110 active:translate-y-0.5 transition-transform cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span className="flex items-center gap-1 font-display text-base font-extrabold tracking-wider">
                          <BatteryCharging className="h-4 w-4 text-teal-300 shrink-0" />
                          <span>PHYSIO RECOVERY</span>
                        </span>
                        <span className="text-[10px] font-bold text-teal-200">
                          Restore Fitness · Keep Rhythm
                        </span>
                      </button>

                      <button
                        type="button"
                        data-testid="pc-rest-day-btn"
                        disabled={isRetired || isTodayCompleted || isTodayMatchDay}
                        onClick={() => handleRunRecovery('full_rest')}
                        className="sm:col-span-3 flex min-h-[52px] flex-col items-center justify-center rounded-xl border-2 border-sky-400/50 bg-gradient-to-b from-[#1e3d6b] to-[#112442] px-3 py-2 text-white shadow-[0_4px_0_#091426] hover:brightness-110 active:translate-y-0.5 transition-transform cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span className="flex items-center gap-1 font-display text-base font-extrabold tracking-wider">
                          <HeartPulse className="h-4 w-4 text-sky-300 shrink-0" />
                          <span>FULL REST DAY</span>
                        </span>
                        <span className="text-[10px] font-bold text-sky-200">
                          Deep Fatigue Clear
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right Column: Session Results + Development Factors + Training Log */}
                <div className="lg:col-span-5 flex flex-col gap-4">
                  {/* Latest Training / Recovery Results Card */}
                  <div
                    data-testid="pc-training-results"
                    className="rounded-2xl border-2 border-white/20 bg-[#091529] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-white/12 pb-2.5">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-amber-300 shrink-0" />
                        <h3 className="font-display text-lg font-extrabold tracking-wider text-white">
                          TRAINING SESSION REPORT
                        </h3>
                      </div>
                      {latestResult && (
                        <span
                          data-testid="pc-training-result-grade"
                          className={`rounded-lg border px-2.5 py-0.5 font-clock text-xs font-black tabular-nums ${getGradeBadgeClasses(
                            latestResult.qualityGrade
                          )}`}
                        >
                          {latestResult.qualityGrade} ({latestResult.qualityScore})
                        </span>
                      )}
                    </div>

                    {latestResult ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4
                              data-testid="pc-training-result-title"
                              className="font-display text-xl font-extrabold text-white leading-tight"
                            >
                              {latestResult.activityName}
                            </h4>
                            <p className="text-[11px] font-semibold text-slate-400">
                              {latestResult.kind === 'rest'
                                ? `${latestResult.durationMinutes}m Recovery Session`
                                : `${latestResult.durationMinutes}m · ${latestResult.intensity.toUpperCase()} Intensity`}
                            </p>
                          </div>

                          {latestResult.overallAfter > latestResult.overallBefore && (
                            <span className="rounded-xl border border-emerald-400/50 bg-emerald-500/25 px-2.5 py-1 font-clock text-xs font-black text-emerald-200 tabular-nums">
                              OVR {latestResult.overallBefore} → {latestResult.overallAfter} (+
                              {latestResult.overallAfter - latestResult.overallBefore})
                            </span>
                          )}
                        </div>

                        {latestResult.minigameFeedback && (
                          <div
                            data-testid="pc-training-result-minigame-badge"
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200"
                          >
                            <span>
                              2D Training Ground:{' '}
                              {getTrainingGroundDrillLabel(latestResult.minigameFeedback.drillType)}
                            </span>
                            <span className="font-clock tabular-nums">
                              {latestResult.minigameFeedback.accuracyPct}% Acc ·{' '}
                              {latestResult.minigameFeedback.successfulAttempts}/
                              {latestResult.minigameFeedback.totalAttempts} Hits
                            </span>
                          </div>
                        )}

                        <p
                          data-testid="pc-training-result-summary"
                          className="rounded-xl border border-white/10 bg-[#0d1c34] px-3 py-2 text-xs font-semibold text-slate-200 leading-relaxed"
                        >
                          {latestResult.summaryNote}
                        </p>

                        {/* Attributes Affected */}
                        {latestResult.attributeChanges.length > 0 && (
                          <div className="space-y-1.5">
                            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                              Attributes Affected
                            </span>
                            <div
                              data-testid="pc-training-result-effects"
                              className="space-y-1.5"
                            >
                              {latestResult.attributeChanges.map((eff) => (
                                <div
                                  key={eff.key}
                                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0d1c34]/85 px-3 py-1.5 text-xs"
                                >
                                  <span className="font-bold text-white">{eff.label}</span>
                                  <div className="flex items-center gap-2 tabular-nums">
                                    {eff.delta > 0 ? (
                                      <span
                                        data-testid={`pc-result-upgrade-${eff.key}`}
                                        className="rounded bg-emerald-500/25 border border-emerald-400/45 px-1.5 py-0.5 font-clock text-[11px] font-black text-emerald-200"
                                      >
                                        {eff.previousValue} → {eff.newValue} (+{eff.delta})
                                      </span>
                                    ) : (
                                      <span className="font-clock text-xs font-black text-slate-200">
                                        {eff.newValue}
                                      </span>
                                    )}
                                    <span className="font-clock text-[11px] font-bold text-sky-300">
                                      +{eff.progressGain} xp ({eff.newProgress}%)
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Condition & Development Progress Footer */}
                        <div className="grid grid-cols-3 gap-2 pt-1">
                          <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2 text-center">
                            <span className="block text-[9px] font-extrabold uppercase text-slate-400">
                              Fitness
                            </span>
                            <span className="font-clock text-xs font-black text-emerald-300 tabular-nums">
                              {latestResult.fitnessBefore}% → {latestResult.fitnessAfter}%
                            </span>
                          </div>
                          <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2 text-center">
                            <span className="block text-[9px] font-extrabold uppercase text-slate-400">
                              Fatigue
                            </span>
                            <span className="font-clock text-xs font-black text-amber-300 tabular-nums">
                              {latestResult.fatigueBefore}% → {latestResult.fatigueAfter}%
                            </span>
                          </div>
                          <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2 text-center">
                            <span className="block text-[9px] font-extrabold uppercase text-slate-400">
                              Dev Progress
                            </span>
                            <span className="font-clock text-xs font-black text-sky-300 tabular-nums">
                              {overallDevProgressPct}%
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="py-5 text-center space-y-1">
                        <p className="font-display text-base font-extrabold text-white">
                          No Session Completed Yet
                        </p>
                        <p className="text-xs font-semibold text-slate-400">
                          Select a drill above and press Start Training Session or launch an Interactive 2D Minigame to develop your player&apos;s attributes.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Development Factors Breakdown */}
                  <div
                    data-testid="pc-development-factors"
                    className="rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-300">
                        <TrendingUp className="h-4 w-4" />
                        <span>Development Factors</span>
                      </span>
                      <span className="font-clock text-xs font-black text-amber-300 tabular-nums">
                        {Math.round(devFactors.combinedMultiplier * 100)}% Efficiency
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-xl border border-white/8 bg-[#0d1c34] px-2.5 py-2">
                        <span className="block text-[10px] font-bold uppercase text-slate-400">
                          Age Curve
                        </span>
                        <span className="font-bold text-white">
                          Age {player.age} ({devFactors.ageFactor.toFixed(2)}x)
                        </span>
                      </div>
                      <div className="rounded-xl border border-white/8 bg-[#0d1c34] px-2.5 py-2">
                        <span className="block text-[10px] font-bold uppercase text-slate-400">
                          Potential Headroom
                        </span>
                        <span className="font-bold text-white">
                          +{Math.max(0, dev.potential - player.overall)} Gap ({devFactors.headroomFactor.toFixed(2)}x)
                        </span>
                      </div>
                      <div className="rounded-xl border border-white/8 bg-[#0d1c34] px-2.5 py-2">
                        <span className="block text-[10px] font-bold uppercase text-slate-400">
                          Match Performance
                        </span>
                        <span className="font-bold text-white">
                          {stats.averageRating != null ? `Avg ${stats.averageRating.toFixed(1)}` : 'Baseline'} ({devFactors.matchPerformanceFactor.toFixed(2)}x)
                        </span>
                      </div>
                      <div className="rounded-xl border border-white/8 bg-[#0d1c34] px-2.5 py-2">
                        <span className="block text-[10px] font-bold uppercase text-slate-400">
                          Consistency &amp; Quality
                        </span>
                        <span className="font-bold text-white">
                          {dev.consistency}% · {devFactors.qualityFactor.toFixed(2)}x
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Training History Log */}
              {dev.trainingHistory.length > 0 && (
                <div
                  data-testid="pc-training-history"
                  className="rounded-2xl border border-white/12 bg-[#091529] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-300">
                      <Activity className="h-3.5 w-3.5 text-sky-300" />
                      <span>Saved Training History ({dev.trainingHistory.length})</span>
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400">
                      Persisted Offline
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[160px] overflow-y-auto pr-1">
                    {dev.trainingHistory.slice(0, 6).map((entry) => {
                      const upgrades = entry.attributeChanges.filter((e) => e.delta > 0);
                      return (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#0d1c34] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-bold text-white">{entry.activityName}</p>
                            <p className="text-[10px] font-semibold text-slate-400 tabular-nums">
                              {entry.kind === 'rest'
                                ? `FIT ${entry.fitnessBefore}%→${entry.fitnessAfter}%`
                                : upgrades.length > 0
                                  ? `${upgrades.map((u) => `${u.label} +${u.delta}`).join(', ')}`
                                  : `Progress advanced · FIT ${entry.fitnessAfter}%`}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 font-clock text-[10px] font-black ${getGradeBadgeClasses(
                              entry.qualityGrade
                            )}`}
                          >
                            {entry.qualityGrade}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>
          )}

          {/* ===================================================================
              PHASE 5: CONTRACTS, RENEWALS, TRANSFERS, AGENT & CAREER HISTORY HUB
             =================================================================== */}
          {activeNavTab === 'club' && (
          <>
          <section
            data-testid="pc-contracts-transfers-hub"
            className="overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34]/96 shadow-[0_18px_44px_rgba(4,12,28,0.68)] ring-2 ring-[#2563eb]/50"
          >
            <div
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5"
              style={{
                background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
              }}
            >
              <div className="flex items-center gap-2.5">
                <Briefcase className="h-5 w-5 text-amber-300 shrink-0" />
                <h2
                  className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none"
                  style={{ textShadow: '0 2px 0 #0a2658' }}
                >
                  CONTRACTS, TRANSFERS &amp; AGENT HUB
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {agentBriefing && (
                  <span
                    data-testid="pc-market-value-badge"
                    className="rounded-lg border border-emerald-300/45 bg-emerald-500/20 px-2.5 py-1 font-clock text-[11px] font-black uppercase tracking-wider text-emerald-200 tabular-nums"
                  >
                    Est. Market Value: {agentBriefing.marketValueFormatted}
                  </span>
                )}
                <span className="rounded-lg border border-white/25 bg-[#0a2558]/70 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-sky-100">
                  {activeTransferOffers.length} Active Transfer{' '}
                  {activeTransferOffers.length === 1 ? 'Offer' : 'Offers'}
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-5">
              {/* Manager Trust, Reputation & Career Contract Actions */}
              <div
                data-testid="pc-manager-trust-panel"
                className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border-2 border-white/15 bg-[#091529] p-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold uppercase tracking-wider text-sky-300">
                        Manager Trust · {getManagerTrustTier(economyState.managerTrust)}
                      </span>
                      <span
                        data-testid="pc-club-trust-value"
                        className="font-clock font-black text-white tabular-nums"
                      >
                        {economyState.managerTrust}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all ${
                          economyState.managerTrust >= 70
                            ? 'bg-emerald-400'
                            : economyState.managerTrust >= 45
                              ? 'bg-sky-400'
                              : economyState.managerTrust >= 25
                                ? 'bg-amber-400'
                                : 'bg-rose-500'
                        }`}
                        style={{ width: `${economyState.managerTrust}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] font-medium text-slate-400">
                      {economyState.isFreeAgent
                        ? 'Build fitness while evaluating Free Agent offers.'
                        : economyState.isTransferListed
                          ? 'Transfer Listed by club management — external & loan offers unlocked.'
                          : 'Strong match ratings and training consistency boost Manager Trust and starting chances.'}
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold uppercase tracking-wider text-amber-300">
                        Public Reputation · {getReputationTierLabel(economyState.reputation)}
                      </span>
                      <span className="font-clock font-black text-amber-200 tabular-nums">
                        {economyState.reputation}/100
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all"
                        style={{ width: `${economyState.reputation}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] font-medium text-slate-400">
                      Unlocks elite sponsorships and attracts stronger Free Agent &amp; transfer offers.
                    </p>
                  </div>
                </div>

                {!isRetired && save.contract && !economyState.isFreeAgent && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid="pc-request-transfer-list-btn"
                      disabled={economyState.isTransferListed}
                      onClick={handleRequestTransferList}
                      className="min-h-[44px] rounded-xl border border-amber-400/55 bg-amber-500/20 px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-amber-100 hover:bg-amber-500/30 disabled:opacity-50 cursor-pointer"
                    >
                      {economyState.isTransferListed ? 'Transfer Listed ✓' : 'Request Transfer List'}
                    </button>
                    <button
                      type="button"
                      data-testid="pc-terminate-contract-btn"
                      onClick={() => setConfirmTerminateContract(true)}
                      className="min-h-[44px] rounded-xl border border-rose-400/50 bg-rose-600/20 px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-rose-100 hover:bg-rose-600/35 cursor-pointer"
                    >
                      Mutual Release (Free Agent)
                    </button>
                  </div>
                )}
              </div>

              {confirmTerminateContract && save.contract && !isRetired && (
                <div
                  role="alertdialog"
                  aria-label="Confirm contract termination"
                  data-testid="pc-terminate-confirm-dialog"
                  className="rounded-2xl border-2 border-rose-400/60 bg-rose-500/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="text-xs sm:text-sm font-bold text-rose-100">
                    Mutually terminate your contract with <strong>{save.contract.clubName}</strong>? You will receive 1 week severance ({formatEuroCurrency(save.contract.weeklySalary)}) and enter Free Agency (€0 weekly wage until signing a new club).
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmTerminateContract(false)}
                      className="min-h-[44px] rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-extrabold uppercase text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      data-testid="pc-terminate-confirm-btn"
                      onClick={handleConfirmTerminateContract}
                      className="min-h-[44px] rounded-xl border border-rose-300 bg-rose-500 px-3.5 py-2 text-xs font-extrabold uppercase text-white cursor-pointer"
                    >
                      Confirm Free Agency
                    </button>
                  </div>
                </div>
              )}

              {/* Row 1: Current Contract + Contract Renewal + Agent Briefing */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* 1. Player Contract Card (4 cols) */}
                {save.contract ? (
                  <div
                    data-testid="pc-contract-card"
                    className="lg:col-span-4 flex flex-col justify-between rounded-2xl border-2 border-white/18 bg-[#091529] p-4 space-y-3"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                        <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-300">
                          <FileText className="h-4 w-4" />
                          <span>Current Contract</span>
                        </span>
                        <span
                          data-testid="pc-contract-status"
                          className={`rounded-lg border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${getContractStatusBadgeClass(
                            save.contract.status
                          )}`}
                        >
                          {save.contract.isLoan ? 'On Loan' : save.contract.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-xl border border-white/8 bg-[#0d1c34] p-2.5">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Current Club
                          </span>
                          <span
                            data-testid="pc-contract-club"
                            className="font-extrabold text-white"
                          >
                            {save.contract.clubName}
                          </span>
                        </div>

                        <div className="rounded-xl border border-white/8 bg-[#0d1c34] p-2.5">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Weekly Salary
                          </span>
                          <span
                            data-testid="pc-contract-salary"
                            className="font-clock text-sm font-black text-emerald-300 tabular-nums"
                          >
                            {formatEuroCurrency(save.contract.weeklySalary)}/wk
                          </span>
                        </div>

                        <div className="rounded-xl border border-white/8 bg-[#0d1c34] p-2.5">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Contract Start
                          </span>
                          <span
                            data-testid="pc-contract-start"
                            className="font-bold text-slate-200"
                          >
                            {save.contract.startDate}
                          </span>
                        </div>

                        <div className="rounded-xl border border-white/8 bg-[#0d1c34] p-2.5">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Contract Expiry
                          </span>
                          <span
                            data-testid="pc-contract-expiry"
                            className="font-bold text-amber-200"
                          >
                            {save.contract.expiryDate}
                          </span>
                        </div>

                        <div className="rounded-xl border border-white/8 bg-[#0d1c34] p-2.5">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Contract Duration
                          </span>
                          <span
                            data-testid="pc-contract-duration"
                            className="font-bold text-white"
                          >
                            {save.contract.durationYears}{' '}
                            {save.contract.durationYears === 1 ? 'Year' : 'Years'} (
                            {save.contract.matchesRemainingUntilExpiry} Matches Left)
                          </span>
                        </div>

                        <div className="rounded-xl border border-white/8 bg-[#0d1c34] p-2.5">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Squad Role
                          </span>
                          <span className="font-bold text-sky-200">
                            {save.contract.squadRole}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#0d1c34]/80 px-3 py-2 text-[11px] font-semibold text-slate-300">
                      Performance Bonuses:{' '}
                      <span className="font-clock font-bold text-emerald-300">
                        +{formatEuroCurrency(save.contract.appearanceBonus)}
                      </span>{' '}
                      per appearance ·{' '}
                      <span className="font-clock font-bold text-amber-300">
                        +{formatEuroCurrency(save.contract.goalOrCleanSheetBonus)}
                      </span>{' '}
                      {isGk ? 'per clean sheet' : 'per goal'}
                    </div>
                  </div>
                ) : (
                  <div
                    data-testid="pc-freeagent-status-card"
                    className="lg:col-span-4 flex flex-col justify-between rounded-2xl border-2 border-amber-400/45 bg-[#091529] p-4 space-y-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                        <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                          <FileText className="h-4 w-4" />
                          <span>Free Agent Status</span>
                        </span>
                        <span className="rounded-lg border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-200">
                          Free Agent
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-200 leading-relaxed">
                        You are currently unattached with <strong className="text-white">€0/wk</strong> club salary. Negotiate and sign any incoming Free Agent offer below to return to competitive club football.
                      </p>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-xl border border-white/8 bg-[#0d1c34] p-2.5">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Wallet Savings
                          </span>
                          <span className="font-clock text-sm font-black text-emerald-300 tabular-nums">
                            {formatEuroCurrency(economyState.walletBalance)}
                          </span>
                        </div>
                        <div className="rounded-xl border border-white/8 bg-[#0d1c34] p-2.5">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Open Offers
                          </span>
                          <span className="font-clock text-sm font-black text-amber-300 tabular-nums">
                            {activeTransferOffers.length} Club(s)
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Contract Renewal Offer Card (4 cols) */}
                <div
                  data-testid="pc-renewal-card"
                  className="lg:col-span-4 flex flex-col justify-between rounded-2xl border-2 border-white/18 bg-[#091529] p-4 space-y-3"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                      <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                        <Sparkles className="h-4 w-4" />
                        <span>Contract Renewal</span>
                      </span>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        {save.renewalOffer ? 'Proposal Ready' : 'No Active Proposal'}
                      </span>
                    </div>

                    {save.renewalOffer ? (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-2.5">
                            <span className="block text-[10px] font-bold uppercase text-amber-200/80">
                              Proposed Length
                            </span>
                            <span
                              data-testid="pc-renewal-length"
                              className="font-display text-lg font-extrabold text-white"
                            >
                              {save.renewalOffer.proposedDurationYears} Years (Until{' '}
                              {save.renewalOffer.expiryDate})
                            </span>
                          </div>

                          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-2.5">
                            <span className="block text-[10px] font-bold uppercase text-emerald-200/80">
                              Proposed Salary
                            </span>
                            <span
                              data-testid="pc-renewal-salary"
                              className="font-clock text-lg font-black text-emerald-300 tabular-nums"
                            >
                              {formatEuroCurrency(save.renewalOffer.proposedWeeklySalary)}/wk
                            </span>
                            <span className="block text-[10px] font-semibold text-emerald-200/75 tabular-nums">
                              {formatEuroCurrency(
                                save.renewalOffer.annualSalary ??
                                  save.renewalOffer.proposedWeeklySalary * 52
                              )}
                              /yr
                            </span>
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-[#0d1c34] px-3 py-2 text-[11px] font-semibold text-slate-200 space-y-0.5">
                          <div>
                            Expected Role:{' '}
                            <strong className="text-sky-300">
                              {save.renewalOffer.proposedSquadRole}
                            </strong>
                            {save.renewalOffer.expectedPlayingTime
                              ? ` · ${save.renewalOffer.expectedPlayingTime}`
                              : ''}
                          </div>
                          <div>
                            Bonuses: +{formatEuroCurrency(save.renewalOffer.appearanceBonus)} App
                            · +{formatEuroCurrency(save.renewalOffer.goalOrCleanSheetBonus)}{' '}
                            {isGk ? 'Clean Sheet' : 'Goal'} · Signing Bonus{' '}
                            {formatEuroCurrency(save.renewalOffer.signingBonus)}
                          </div>
                          {save.renewalOffer.clubExpectations && (
                            <p className="text-slate-300">{save.renewalOffer.clubExpectations}</p>
                          )}
                        </div>

                        <p className="text-xs font-medium text-slate-300 leading-relaxed">
                          {save.renewalOffer.clubEvaluationNote}
                        </p>
                      </div>
                    ) : (
                      <div className="py-4 text-center space-y-2">
                        <p className="font-display text-base font-extrabold text-white">
                          No Pending Contract Renewal
                        </p>
                        <p className="text-xs font-semibold text-slate-400 leading-relaxed">
                          Your current club evaluates renewals based on your performances, overall
                          rating, squad role, and remaining contract duration.
                        </p>
                      </div>
                    )}
                  </div>

                  {save.renewalOffer ? (
                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-testid="pc-accept-renewal-btn"
                          onClick={handleAcceptRenewal}
                          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-3 py-2 font-display text-base font-extrabold tracking-wider text-white shadow-[0_3px_0_#0b4512] hover:brightness-105 cursor-pointer"
                        >
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>ACCEPT RENEWAL</span>
                        </button>

                        <button
                          type="button"
                          data-testid="pc-reject-renewal-btn"
                          onClick={handleRejectRenewal}
                          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-600/20 px-3 py-2 font-display text-base font-extrabold tracking-wider text-rose-200 hover:bg-rose-600/35 cursor-pointer"
                        >
                          <XCircle className="h-4 w-4 shrink-0" />
                          <span>REJECT</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        data-testid="pc-negotiate-renewal-btn"
                        disabled={isRetired}
                        onClick={() =>
                          setNegotiationModal({
                            kind: 'renewal',
                            clubName: save.renewalOffer!.clubName,
                            baselineSalary: save.renewalOffer!.proposedWeeklySalary,
                            baselineDurationYears: save.renewalOffer!.proposedDurationYears,
                            baselineSquadRole: save.renewalOffer!.proposedSquadRole,
                            salary: save.renewalOffer!.proposedWeeklySalary,
                            durationYears: save.renewalOffer!.proposedDurationYears,
                            squadRole: save.renewalOffer!.proposedSquadRole,
                            round: 1,
                            lastOutcome: null,
                          })
                        }
                        className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/20 px-3 py-2 font-display text-sm font-extrabold tracking-wider text-sky-100 hover:bg-sky-500/30 cursor-pointer"
                      >
                        <Briefcase className="h-4 w-4 shrink-0" />
                        <span>NEGOTIATE TERMS</span>
                      </button>
                    </div>
                  ) : save.contract ? (
                    <button
                      type="button"
                      data-testid="pc-request-renewal-btn"
                      onClick={handleRequestRenewal}
                      className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                    >
                      <Sparkles className="h-4 w-4 shrink-0" />
                      <span>Request Renewal Offer From Club</span>
                    </button>
                  ) : null}
                </div>

                {/* 3. Player Agent System Card (4 cols) */}
                {agentBriefing && (
                  <div
                    data-testid="pc-agent-briefing"
                    className="lg:col-span-4 flex flex-col justify-between rounded-2xl border-2 border-white/18 bg-[#091529] p-4 space-y-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                        <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                          <UserCheck className="h-4 w-4" />
                          <span>Player Agent · {agentBriefing.agentName}</span>
                        </span>
                        <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                          Advisory Only
                        </span>
                      </div>

                      <h4
                        data-testid="pc-agent-headline"
                        className="font-display text-lg font-extrabold text-white leading-snug"
                      >
                        {agentBriefing.headline}
                      </h4>

                      <div className="space-y-1.5 max-h-[180px] overflow-y-auto pr-1">
                        {agentBriefing.notifications.map((note) => (
                          <div
                            key={note.id}
                            data-testid={`pc-agent-note-${note.category}`}
                            className={`rounded-xl border px-3 py-2 text-xs ${
                              note.category === 'contract_renewal'
                                ? 'border-amber-400/40 bg-amber-500/15 text-amber-100'
                                : note.category === 'transfer_completed'
                                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                                  : note.category === 'contract_expiry'
                                    ? 'border-rose-400/40 bg-rose-500/15 text-rose-100'
                                    : 'border-sky-400/35 bg-sky-500/12 text-sky-100'
                            }`}
                          >
                            <span className="block font-extrabold">{note.title}</span>
                            <p className="mt-0.5 text-[11px] font-medium opacity-95 leading-relaxed">
                              {note.message}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <p className="text-[11px] font-semibold text-slate-400">
                      {agentBriefing.contractAlert ?? 'Contract status healthy.'} All final contract
                      and transfer decisions remain 100% under your control.
                    </p>
                  </div>
                )}
              </div>

              {/* Row 2: Transfer Window Banner + Multi-Stage Transfer Offers */}
              <div data-testid="pc-transfer-offers" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ArrowRightLeft className="h-4 w-4 text-sky-300" />
                    <h3 className="font-display text-xl font-extrabold tracking-wider text-white">
                      TRANSFER INTEREST &amp; CLUB OFFERS ({activeTransferOffers.length})
                    </h3>
                  </div>
                  <div
                    data-testid="pc-transfer-window-banner"
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider ${
                      worldTransferWindow.isOpen
                        ? worldTransferWindow.isDeadlineDay
                          ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                          : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-400/40 bg-slate-800/70 text-slate-300'
                    }`}
                  >
                    {worldTransferWindow.windowLabel} ·{' '}
                    {worldTransferWindow.isOpen
                      ? `${worldTransferWindow.daysRemaining}d left (${worldTransferWindow.nextWindowHint})`
                      : economyState.isFreeAgent
                        ? 'Free Agent Signing Allowed'
                        : (save.contract?.matchesRemainingUntilExpiry ?? 20) <= 6
                          ? 'Pre-Contract Talks Allowed'
                          : worldTransferWindow.nextWindowHint}
                  </div>
                </div>

                {activeTransferOffers.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/15 bg-[#091529] p-6 text-center">
                    <p className="font-display text-lg font-extrabold text-white">
                      No Active Transfer Offers Right Now
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-400">
                      Continue playing matches or training to attract scouting reports from clubs across all pyramid &amp; top divisions.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {activeTransferOffers.map((offer) => {
                      const offerClubObj = getOfflineClubById(offer.clubId);
                      const offerVisual = offerClubObj
                        ? clubToVisualMeta(realClubToClubDefinition(offerClubObj), 'home')
                        : null;
                      const stage = offer.pipelineStage ?? 'personal_terms';
                      const stageLabelMap: Record<string, string> = {
                        scouting: '1/4 Scouting Shortlist',
                        registered_interest: '2/4 Registered Interest',
                        club_bid: '3/4 Formal Club Bid',
                        selling_club_negotiation: '3/4 Club Fee Counter',
                        personal_terms: '4/4 Personal Terms Ready',
                        agreed: 'Terms Agreed — Ready to Sign',
                      };
                      const gate = evaluateTransferCompletionGate({
                        offer,
                        clubId: save.clubId,
                        leagueId: save.leagueId,
                        matchesRemainingUntilExpiry:
                          save.contract?.matchesRemainingUntilExpiry ?? 20,
                        weekNumber: save.calendar?.currentWeekNumber ?? 1,
                        dayIndex: save.calendar?.activeDayIndex ?? 0,
                        seasonLabel: save.seasonLabel,
                      });
                      const stageStepIdx =
                        stage === 'scouting'
                          ? 1
                          : stage === 'registered_interest'
                            ? 2
                            : stage === 'club_bid' || stage === 'selling_club_negotiation'
                              ? 3
                              : 4;

                      return (
                        <div
                          key={offer.offerId}
                          data-testid={`pc-transfer-offer-card-${offer.clubId}`}
                          className="flex flex-col justify-between rounded-2xl border-2 border-white/18 bg-[#091529] p-4 space-y-3 hover:border-sky-400/50 transition-all"
                        >
                          <div className="space-y-3">
                            {/* Club & League Header */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {offerVisual && (
                                  <TeamCrest
                                    team="blue"
                                    visual={offerVisual}
                                    size={40}
                                    className="shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <h4
                                      data-testid={`pc-offer-club-name-${offer.clubId}`}
                                      className="truncate font-display text-xl font-extrabold text-white leading-tight"
                                    >
                                      {offer.clubName}
                                    </h4>
                                    {offer.offerType && (
                                      <span
                                        className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                                          offer.offerType === 'Loan Offer'
                                            ? 'bg-sky-400 text-slate-950'
                                            : offer.offerType === 'Free Transfer' ||
                                                offer.offerType === 'Pre-Contract'
                                              ? 'bg-amber-400 text-slate-950'
                                              : 'bg-white/15 text-slate-100'
                                        }`}
                                      >
                                        {offer.offerType}
                                      </span>
                                    )}
                                  </div>
                                  <p className="truncate text-xs font-semibold text-sky-200">
                                    {offer.leagueName} · {offer.country}
                                  </p>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <span className="block rounded-lg border border-white/12 bg-[#0d1c34] px-2 py-0.5 font-clock text-xs font-black text-white tabular-nums">
                                  OVR {offer.clubOverall}
                                </span>
                                <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-300">
                                  <Star className="h-3 w-3 fill-amber-300" />
                                  {offer.reputationLabel}
                                </span>
                              </div>
                            </div>

                            {/* Pipeline Progress Indicator */}
                            <div
                              data-testid={`pc-offer-stage-${offer.clubId}`}
                              className="rounded-xl border border-white/10 bg-[#0d1c34] px-3 py-2 space-y-1.5"
                            >
                              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider">
                                <span
                                  className={
                                    stage === 'agreed' || stage === 'personal_terms'
                                      ? 'text-emerald-300'
                                      : stage === 'selling_club_negotiation'
                                        ? 'text-amber-300'
                                        : 'text-sky-300'
                                  }
                                >
                                  {stageLabelMap[stage] ?? 'Active Approach'}
                                </span>
                                {offer.windowRestricted && (
                                  <span className="text-amber-300">Window Locked</span>
                                )}
                              </div>
                              <div className="grid grid-cols-4 gap-1">
                                {[1, 2, 3, 4].map((stepNum) => (
                                  <div
                                    key={stepNum}
                                    className={`h-1.5 rounded-sm ${
                                      stepNum <= stageStepIdx
                                        ? stageStepIdx === 4
                                          ? 'bg-emerald-400'
                                          : 'bg-sky-400'
                                        : 'bg-white/10'
                                    }`}
                                  />
                                ))}
                              </div>
                              {offer.sellingClubNote && (
                                <p className="text-[11px] font-semibold text-slate-300 leading-snug">
                                  {offer.sellingClubNote}
                                </p>
                              )}
                            </div>

                            {/* Contract & Role Details */}
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div className="rounded-xl border border-white/8 bg-[#0d1c34] p-2">
                                <span className="block text-[10px] font-bold uppercase text-slate-400">
                                  Salary Offer
                                </span>
                                <span
                                  data-testid={`pc-offer-salary-${offer.clubId}`}
                                  className="font-clock text-sm font-black text-emerald-300 tabular-nums"
                                >
                                  {formatEuroCurrency(offer.proposedWeeklySalary)}/wk
                                </span>
                                <span className="block text-[10px] font-semibold text-slate-400 tabular-nums">
                                  {formatEuroCurrency(
                                    offer.annualSalary ?? offer.proposedWeeklySalary * 52
                                  )}
                                  /yr
                                </span>
                              </div>

                              <div className="rounded-xl border border-white/8 bg-[#0d1c34] p-2">
                                <span className="block text-[10px] font-bold uppercase text-slate-400">
                                  Proposed Contract
                                </span>
                                <span className="font-bold text-white">
                                  {offer.proposedDurationYears} Years ({offer.expiryDate})
                                </span>
                                {(offer.signingBonus ?? 0) > 0 && (
                                  <span className="block text-[10px] font-semibold text-emerald-300 tabular-nums">
                                    +{formatEuroCurrency(offer.signingBonus ?? 0)} Bonus
                                  </span>
                                )}
                              </div>

                              <div className="rounded-xl border border-white/8 bg-[#0d1c34] p-2">
                                <span className="block text-[10px] font-bold uppercase text-slate-400">
                                  Expected Squad Role
                                </span>
                                <span
                                  data-testid={`pc-offer-role-${offer.clubId}`}
                                  className="font-extrabold text-amber-200"
                                >
                                  {offer.expectedSquadRole}
                                </span>
                                {offer.expectedPlayingTime && (
                                  <span className="block text-[10px] font-semibold text-slate-400">
                                    {offer.expectedPlayingTime}
                                  </span>
                                )}
                              </div>

                              <div className="rounded-xl border border-white/8 bg-[#0d1c34] p-2">
                                <span className="block text-[10px] font-bold uppercase text-slate-400">
                                  Fee &amp; Buyout Clause
                                </span>
                                <span className="font-clock font-black text-sky-300 tabular-nums">
                                  {offer.transferFeeFormatted}
                                </span>
                                {(offer.releaseClause ?? 0) > 0 && (
                                  <span className="block text-[10px] font-semibold text-slate-400 tabular-nums">
                                    Clause {formatTransferFee(offer.releaseClause ?? 0)}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="rounded-xl border border-white/10 bg-[#0d1c34]/85 px-3 py-2 text-[11px] font-semibold text-slate-300 space-y-1">
                              <p className="text-slate-200">{offer.squadRequirementNote}</p>
                              <p className="text-sky-200/90">
                                <strong>Agent Note:</strong> {offer.agentAdvice}
                              </p>
                            </div>
                          </div>

                          <div className="space-y-2 pt-1">
                            {(stage === 'scouting' || stage === 'registered_interest') && (
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  data-testid={`pc-engage-transfer-${offer.clubId}`}
                                  disabled={isRetired}
                                  onClick={() =>
                                    handleProgressTransferStage(offer.offerId, 'engage_agent')
                                  }
                                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-sky-400/55 bg-sky-500/25 px-3 py-2 font-display text-sm font-extrabold tracking-wider text-sky-100 hover:bg-sky-500/35 cursor-pointer"
                                >
                                  <UserCheck className="h-4 w-4 shrink-0" />
                                  <span>INVITE BID</span>
                                </button>
                                <button
                                  type="button"
                                  data-testid={`pc-reject-transfer-${offer.clubId}`}
                                  onClick={() => handleRejectTransfer(offer.clubId)}
                                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-600/20 px-3 py-2 font-display text-base font-extrabold tracking-wider text-rose-200 hover:bg-rose-600/35 cursor-pointer"
                                >
                                  <XCircle className="h-4 w-4 shrink-0" />
                                  <span>DISMISS</span>
                                </button>
                              </div>
                            )}

                            {(stage === 'club_bid' || stage === 'selling_club_negotiation') && (
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  data-testid={`pc-club-approval-${offer.clubId}`}
                                  disabled={isRetired}
                                  onClick={() =>
                                    handleProgressTransferStage(
                                      offer.offerId,
                                      stage === 'selling_club_negotiation'
                                        ? 'bridge_counter_fee'
                                        : 'submit_to_club'
                                    )
                                  }
                                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/25 px-3 py-2 font-display text-xs font-extrabold tracking-wider text-amber-100 hover:bg-amber-500/35 cursor-pointer"
                                >
                                  <ArrowRightLeft className="h-4 w-4 shrink-0" />
                                  <span>
                                    {stage === 'selling_club_negotiation'
                                      ? 'MEET COUNTER FEE'
                                      : 'SUBMIT TO CLUB'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  data-testid={`pc-reject-transfer-${offer.clubId}`}
                                  onClick={() => handleRejectTransfer(offer.clubId)}
                                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-600/20 px-3 py-2 font-display text-base font-extrabold tracking-wider text-rose-200 hover:bg-rose-600/35 cursor-pointer"
                                >
                                  <XCircle className="h-4 w-4 shrink-0" />
                                  <span>REJECT</span>
                                </button>
                              </div>
                            )}

                            {(stage === 'personal_terms' || stage === 'agreed') && (
                              <>
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    data-testid={`pc-accept-transfer-${offer.clubId}`}
                                    disabled={isRetired || !gate.canSign}
                                    title={gate.canSign ? undefined : gate.reason}
                                    onClick={() => handleAcceptTransfer(offer.clubId)}
                                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-3 py-2 font-display text-base font-extrabold tracking-wider text-white shadow-[0_3px_0_#0b4512] hover:brightness-105 disabled:opacity-45 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                                    <span>{gate.canSign ? 'SIGN DEAL' : 'WINDOW CLOSED'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    data-testid={`pc-reject-transfer-${offer.clubId}`}
                                    onClick={() => handleRejectTransfer(offer.clubId)}
                                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-600/20 px-3 py-2 font-display text-base font-extrabold tracking-wider text-rose-200 hover:bg-rose-600/35 cursor-pointer"
                                  >
                                    <XCircle className="h-4 w-4 shrink-0" />
                                    <span>REJECT</span>
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  data-testid={`pc-negotiate-transfer-${offer.clubId}`}
                                  disabled={isRetired}
                                  onClick={() =>
                                    setNegotiationModal({
                                      kind: economyState.isFreeAgent ? 'free_agent' : 'transfer',
                                      offerIdOrClubId: offer.offerId,
                                      clubName: offer.clubName,
                                      baselineSalary: offer.proposedWeeklySalary,
                                      baselineDurationYears: offer.proposedDurationYears,
                                      baselineSquadRole: offer.expectedSquadRole,
                                      salary: offer.proposedWeeklySalary,
                                      durationYears: offer.proposedDurationYears,
                                      squadRole: offer.expectedSquadRole,
                                      signingBonus:
                                        offer.signingBonus ??
                                        Math.round(offer.proposedWeeklySalary * 2),
                                      releaseClause:
                                        offer.releaseClause ??
                                        Math.round(
                                          Math.max(1_500_000, offer.proposedWeeklySalary * 165)
                                        ),
                                      round: (offer.negotiationRoundsUsed ?? 0) + 1,
                                      lastOutcome: null,
                                    })
                                  }
                                  className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/20 px-3 py-2 font-display text-sm font-extrabold tracking-wider text-sky-100 hover:bg-sky-500/30 cursor-pointer"
                                >
                                  <Briefcase className="h-4 w-4 shrink-0" />
                                  <span>NEGOTIATE TERMS</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Row 3: Transfer History & Career Club Stints */}
              <div
                data-testid="pc-transfer-history"
                className="rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-amber-300" />
                    <h3 className="font-display text-lg font-extrabold tracking-wider text-white">
                      CAREER CLUB STINTS &amp; TRANSFER HISTORY
                    </h3>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {(save.clubStints ?? []).length} Club{' '}
                    {(save.clubStints ?? []).length === 1 ? 'Stint' : 'Stints'} ·{' '}
                    {(save.transferHistory ?? []).length} Completed{' '}
                    {(save.transferHistory ?? []).length === 1 ? 'Transfer' : 'Transfers'}
                  </span>
                </div>

                {/* Club Stints Table */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {(save.clubStints ?? []).map((stint) => (
                    <div
                      key={stint.stintId}
                      data-testid={`pc-club-stint-${stint.clubId}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0d1c34] p-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-lg font-extrabold text-white">
                            {stint.clubName}
                          </span>
                          <span className="rounded bg-sky-500/20 border border-sky-400/35 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-200">
                            {stint.departedDate ? 'Previous Club' : 'Current Club'}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-slate-300">
                          {stint.leagueName} · Joined {stint.joinedDate}
                          {stint.departedDate ? ` → ${stint.departedDate}` : ''}
                        </p>
                        <p className="text-[11px] font-semibold text-slate-400">
                          Fee: {stint.transferFeeFormatted} · Contract:{' '}
                          {formatEuroCurrency(stint.weeklySalary)}/wk ({stint.contractDurationYears}y ·{' '}
                          {stint.squadRole})
                        </p>
                      </div>

                      <div className="text-right font-clock tabular-nums space-y-0.5">
                        <div className="text-sm font-black text-white">
                          {stint.appearances} APPS
                        </div>
                        <div className="text-[11px] font-bold text-emerald-300">
                          {isGk
                            ? `${stint.cleanSheets} CS`
                            : `${stint.goals}G · ${stint.assists}A`}
                        </div>
                        <div className="text-[10px] font-bold text-amber-300">
                          Avg {stint.averageRating != null ? stint.averageRating.toFixed(1) : '—'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Chronological Transfer Log */}
                {(save.transferHistory ?? []).length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                      Completed Career Transfers
                    </span>
                    {(save.transferHistory ?? []).map((tr) => (
                      <div
                        key={tr.id}
                        data-testid={`pc-transfer-record-${tr.toClubId}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs"
                      >
                        <div className="font-bold text-white">
                          {tr.transferDate} ({tr.seasonLabel}):{' '}
                          <span className="text-slate-300">{tr.fromClubName}</span> →{' '}
                          <span className="text-emerald-300">{tr.toClubName}</span> (
                          {tr.toLeagueName})
                        </div>
                        <div className="font-clock text-[11px] font-black text-amber-200 tabular-nums">
                          Fee: {tr.transferFeeFormatted} ·{' '}
                          {formatEuroCurrency(tr.weeklySalary)}/wk ({tr.contractDurationYears}y ·{' '}
                          {tr.expectedSquadRole})
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ===================================================================
              PHASE 6: INTERNATIONAL CAREER & NATIONAL TEAM HUB
             =================================================================== */}
          {intl && (
            <section
              data-testid="pc-international-career-hub"
              className="overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34]/96 shadow-[0_18px_44px_rgba(4,12,28,0.68)] ring-2 ring-[#2563eb]/50"
            >
              {/* Header Bar */}
              <div
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5"
                style={{
                  background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                  borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
                }}
              >
                <div className="flex items-center gap-2.5">
                  <Globe className="h-5 w-5 text-amber-300 shrink-0" />
                  <h2
                    className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none"
                    style={{ textShadow: '0 2px 0 #0a2658' }}
                  >
                    INTERNATIONAL CAREER &amp; NATIONAL TEAM HUB
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    data-testid="pc-intl-eligibility-badge"
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider ${
                      intl.supported
                        ? 'border-emerald-300/45 bg-emerald-500/20 text-emerald-200'
                        : 'border-amber-300/45 bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {intl.supported
                      ? `${intl.nationalTeamName ?? player.nationality} Eligible (${intl.confederation})`
                      : `${player.nationality} National Team Unavailable`}
                  </span>
                  <span
                    data-testid="pc-intl-caps-badge"
                    className="rounded-lg border border-white/25 bg-[#0a2558]/70 px-2.5 py-1 font-clock text-[11px] font-black uppercase tracking-wider text-sky-100 tabular-nums"
                  >
                    {intl.stats.caps} Caps · {intl.stats.goals} Intl Goals · {intl.stats.trophiesWon} Trophies
                  </span>
                </div>
              </div>

              <div className="p-4 sm:p-5 space-y-5">
                {/* Row 1: National Team Eligibility + Call-Up Selection & Squad Role */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* 1. National Team Eligibility & Manager Evaluation Card (5 cols) */}
                  <div
                    data-testid="pc-intl-eligibility-card"
                    className="lg:col-span-5 flex flex-col justify-between rounded-2xl border-2 border-white/18 bg-[#091529] p-4 space-y-3"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                        <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-300">
                          <Shield className="h-4 w-4" />
                          <span>National Team Eligibility</span>
                        </span>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          {intl.confederation ?? 'FIFA'}
                        </span>
                      </div>

                      {intl.supported && nationalEligibility.nationalTeam && nationalTeamVisual ? (
                        <>
                          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#0d1c34] p-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <TeamCrest
                                team="blue"
                                visual={nationalTeamVisual}
                                size={48}
                                className="shrink-0"
                              />
                              <div className="min-w-0">
                                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                                  Verified National Squad · {nationalEligibility.nationalTeam.confederation}
                                </span>
                                <h3
                                  data-testid="pc-intl-team-name"
                                  className="truncate font-display text-2xl font-extrabold text-white leading-tight"
                                >
                                  {nationalEligibility.nationalTeam.name}
                                </h3>
                                <p className="truncate text-xs font-semibold text-slate-300">
                                  {nationalEligibility.nationalTeam.stadium} · {nationalEligibility.nationalTeam.tacticalStyle}
                                </p>
                              </div>
                            </div>

                            <div className="text-center rounded-xl border border-white/15 bg-[#091529] px-2.5 py-1.5 shrink-0">
                              <span className="block text-[9px] font-extrabold uppercase text-slate-400">
                                NT OVR
                              </span>
                              <span
                                data-testid="pc-intl-team-ovr"
                                className="font-clock text-lg font-black text-white tabular-nums"
                              >
                                {nationalEligibility.nationalTeam.ratings.overall}
                              </span>
                            </div>
                          </div>

                          {/* National Manager Selection Evaluation */}
                          {intl.currentEvaluation && (
                            <div
                              data-testid="pc-intl-manager-evaluation"
                              className="space-y-2 rounded-xl border border-white/10 bg-[#0d1c34]/85 p-3"
                            >
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-extrabold uppercase tracking-wider text-amber-300">
                                  National Selection Evaluation
                                </span>
                                <span
                                  data-testid="pc-intl-selection-score"
                                  className="font-clock font-black text-white tabular-nums"
                                >
                                  Score {intl.currentEvaluation.selectionScore} / {intl.currentEvaluation.thresholdToCallUp} Req
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-2 text-[11px]">
                                <div className="rounded-lg border border-white/8 bg-[#091529] px-2.5 py-1.5">
                                  <span className="block text-[9px] font-bold uppercase text-slate-400">
                                    Expected National Role
                                  </span>
                                  <span
                                    data-testid="pc-intl-expected-role"
                                    className="font-extrabold text-sky-200"
                                  >
                                    {intl.currentEvaluation.selectedRole} ({intl.currentEvaluation.expectedSquadRole})
                                  </span>
                                </div>

                                <div className="rounded-lg border border-white/8 bg-[#091529] px-2.5 py-1.5">
                                  <span className="block text-[9px] font-bold uppercase text-slate-400">
                                    Positional Depth Rank ({pos})
                                  </span>
                                  <span className="font-clock font-black text-white tabular-nums">
                                    #{intl.currentEvaluation.positionRankInPool} of {intl.currentEvaluation.totalPositionCompetitors}
                                  </span>
                                </div>
                              </div>

                              {intl.currentEvaluation.topCompetitorName && (
                                <p className="text-[11px] font-semibold text-slate-300">
                                  Top Positional Competitor:{' '}
                                  <strong className="text-white">
                                    {intl.currentEvaluation.topCompetitorName}
                                  </strong>{' '}
                                  (OVR {intl.currentEvaluation.topCompetitorOvr})
                                </p>
                              )}

                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] pt-1">
                                <div className="rounded-lg border border-white/8 bg-[#091529] px-2 py-1">
                                  <span className="block font-bold uppercase text-slate-400">Club Form</span>
                                  <span className="font-clock font-black text-emerald-300 tabular-nums">
                                    {intl.currentEvaluation.factors.clubPerformanceFactor >= 0 ? '+' : ''}
                                    {intl.currentEvaluation.factors.clubPerformanceFactor.toFixed(1)}
                                  </span>
                                </div>
                                <div className="rounded-lg border border-white/8 bg-[#091529] px-2 py-1">
                                  <span className="block font-bold uppercase text-slate-400">Consistency</span>
                                  <span className="font-clock font-black text-sky-300 tabular-nums">
                                    {intl.currentEvaluation.factors.consistencyFactor >= 0 ? '+' : ''}
                                    {intl.currentEvaluation.factors.consistencyFactor.toFixed(1)}
                                  </span>
                                </div>
                                <div className="rounded-lg border border-white/8 bg-[#091529] px-2 py-1">
                                  <span className="block font-bold uppercase text-slate-400">League Tier</span>
                                  <span className="font-clock font-black text-amber-200 tabular-nums">
                                    {(intl.currentEvaluation.factors.competitionTierFactor ?? 0) >= 0 ? '+' : ''}
                                    {(intl.currentEvaluation.factors.competitionTierFactor ?? 0).toFixed(1)}
                                  </span>
                                </div>
                                <div className="rounded-lg border border-white/8 bg-[#091529] px-2 py-1">
                                  <span className="block font-bold uppercase text-slate-400">Rep &amp; Pop</span>
                                  <span className="font-clock font-black text-purple-300 tabular-nums">
                                    {(intl.currentEvaluation.factors.reputationFactor ?? 0) >= 0 ? '+' : ''}
                                    {(intl.currentEvaluation.factors.reputationFactor ?? 0).toFixed(1)}
                                  </span>
                                </div>
                              </div>

                              <p
                                data-testid="pc-intl-manager-note"
                                className="text-xs font-medium text-slate-200 leading-relaxed"
                              >
                                {intl.currentEvaluation.managerNote}
                              </p>
                            </div>
                          )}
                        </>
                      ) : (
                        <div
                          data-testid="pc-intl-unsupported-notice"
                          className="rounded-xl border border-amber-400/40 bg-amber-500/12 p-4 space-y-2"
                        >
                          <h3 className="font-display text-lg font-extrabold text-amber-200">
                            {player.nationality} National Team Currently Unavailable
                          </h3>
                          <p className="text-xs font-semibold text-slate-200 leading-relaxed">
                            {intl.unavailableReason ??
                              nationalEligibility.statusMessage ??
                              `The ${player.nationality} national team does not yet have a complete verified 11v11 squad in the local offline database. No fictional players or squads are invented.`}
                          </p>
                          <p className="text-[11px] font-medium text-slate-400">
                            Your club career, training, transfers, and contracts remain 100% active.
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#0d1c34]/80 px-3 py-2 text-[11px] font-semibold text-slate-300 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span>International Standing:</span>
                        <span
                          data-testid="pc-intl-standing-tier"
                          className="font-bold text-sky-300"
                        >
                          {intl.standingTier ?? (intl.stats.caps > 0 ? 'Newly Called Up' : 'Uncapped')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>First International Appearance:</span>
                        <span
                          data-testid="pc-intl-first-cap"
                          className="font-bold text-emerald-300"
                        >
                          {intl.stats.firstCapDate && intl.stats.firstCapOpponent
                            ? `${intl.stats.firstCapDate} vs ${intl.stats.firstCapOpponent}`
                            : 'Awaiting International Debut'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 2. International Call-Up Selection & Squad View Card (7 cols) */}
                  <div
                    data-testid="pc-intl-callup-card"
                    className="lg:col-span-7 flex flex-col justify-between rounded-2xl border-2 border-white/18 bg-[#091529] p-4 space-y-3"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                        <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                          <Users className="h-4 w-4" />
                          <span>International Call-Up &amp; Squad Selection</span>
                        </span>
                        {activeCallUp ? (
                          <span
                            data-testid="pc-intl-callup-status"
                            className={`rounded-lg border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                              activeCallUp.status === 'accepted'
                                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                                : 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                            }`}
                          >
                            {activeCallUp.status === 'accepted'
                              ? 'Call-Up Accepted · On Calendar'
                              : 'Official Call-Up Received'}
                          </span>
                        ) : (
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                            No Active Call-Up Window
                          </span>
                        )}
                      </div>

                      {activeCallUp ? (
                        <div className="space-y-3">
                          {/* Competition & Matchup Banner */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-sky-400/35 bg-gradient-to-r from-[#132d56] to-[#0d1c34] p-3.5">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  data-testid="pc-intl-callup-competition"
                                  className="rounded bg-amber-400/25 border border-amber-300/50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200"
                                >
                                  {activeCallUp.competitionName}
                                </span>
                                <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                                  {activeCallUp.stageLabel} · Week {activeCallUp.windowWeekNumber}
                                </span>
                              </div>

                              <h4
                                data-testid="pc-intl-callup-fixture"
                                className="font-display text-2xl font-extrabold text-white leading-tight"
                              >
                                {activeCallUp.nationalTeamName} vs {activeCallUp.opponentName}
                              </h4>

                              <p className="text-xs font-semibold text-slate-300">
                                Venue: {activeCallUp.stadium} · Expected Role:{' '}
                                <strong
                                  data-testid="pc-intl-callup-role"
                                  className="text-emerald-300"
                                >
                                  {activeCallUp.selectedRole} ({activeCallUp.expectedSquadRole})
                                </strong>
                              </p>
                            </div>

                            {nationalTeamVisual && callUpOpponentVisual && (
                              <div className="flex items-center gap-2.5 shrink-0 self-center">
                                <TeamCrest team="blue" visual={nationalTeamVisual} size={44} />
                                <span className="font-display text-lg font-extrabold text-amber-300">
                                  VS
                                </span>
                                <TeamCrest team="red" visual={callUpOpponentVisual} size={44} />
                              </div>
                            )}
                          </div>

                          <p className="text-xs font-medium text-slate-300 leading-relaxed">
                            {activeCallUp.managerNote}
                          </p>

                          {/* Toggleable National Squad Selection Preview */}
                          <div className="space-y-2">
                            <button
                              type="button"
                              data-testid="pc-intl-toggle-squad-btn"
                              onClick={() => setShowNationalSquadList((v) => !v)}
                              className="flex w-full items-center justify-between rounded-xl border border-white/15 bg-[#0d1c34] px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-sky-200 hover:bg-[#13294b] cursor-pointer"
                            >
                              <span>
                                {showNationalSquadList
                                  ? 'Hide National Team Squad Selection'
                                  : `View Selected National Squad (${activeCallUp.squadPreviewNames.length} Featured Players)`}
                              </span>
                              {showNationalSquadList ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </button>

                            {showNationalSquadList && (
                              <div
                                data-testid="pc-intl-squad-list"
                                className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[190px] overflow-y-auto rounded-xl border border-white/10 bg-[#0d1c34]/90 p-2.5"
                              >
                                {activeCallUp.squadPreviewNames.map((entryLabel, idx) => (
                                  <div
                                    key={`${entryLabel}-${idx}`}
                                    className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs ${
                                      idx === 0
                                        ? 'border-amber-400/55 bg-amber-500/20 text-white font-extrabold'
                                        : 'border-white/8 bg-[#091529] text-slate-200'
                                    }`}
                                  >
                                    <span className="truncate">
                                      {entryLabel}
                                      {idx === 0 ? ' (YOU)' : ''}
                                    </span>
                                    <span className="text-[10px] font-bold text-sky-300 shrink-0">
                                      {idx === 0 ? activeCallUp.selectedRole : 'Squad'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="py-6 text-center space-y-2">
                          <p className="font-display text-lg font-extrabold text-white">
                            {intl.supported
                              ? 'Awaiting Next International Call-Up Window'
                              : 'National Team Unavailable in Local Database'}
                          </p>
                          <p className="text-xs font-semibold text-slate-400 max-w-lg mx-auto leading-relaxed">
                            {intl.supported
                              ? 'National team managers evaluate your overall rating, position depth, recent club performances, match consistency, and player development during international windows.'
                              : intl.unavailableReason}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Call-Up Action Buttons */}
                    {activeCallUp && !isRetired && (
                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        {activeCallUp.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              data-testid="pc-intl-accept-callup-btn"
                              onClick={handleAcceptCallUp}
                              className="flex-1 min-h-[44px] flex items-center justify-center gap-2 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-4 py-2 font-display text-lg font-extrabold tracking-wider text-white shadow-[0_3px_0_#0b4512] hover:brightness-105 cursor-pointer"
                            >
                              <CheckCircle2 className="h-4 w-4 shrink-0" />
                              <span>ACCEPT CALL-UP &amp; JOIN SQUAD</span>
                            </button>

                            <button
                              type="button"
                              data-testid="pc-intl-decline-callup-btn"
                              onClick={handleDeclineCallUp}
                              className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-600/20 px-4 py-2 font-display text-base font-extrabold tracking-wider text-rose-200 hover:bg-rose-600/35 cursor-pointer"
                            >
                              <XCircle className="h-4 w-4 shrink-0" />
                              <span>DECLINE</span>
                            </button>
                          </>
                        )}

                        {activeCallUp.status === 'accepted' && (
                          <div className="w-full space-y-2.5">
                            {activeCallUp.matchObjectives && activeCallUp.matchObjectives.length > 0 && (
                              <div className="rounded-xl border border-sky-400/25 bg-[#0d1c34] p-3 space-y-1">
                                <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                                  International Match Objectives
                                </div>
                                {activeCallUp.matchObjectives.map((obj) => (
                                  <div key={obj} className="text-xs text-slate-200">
                                    • {obj}
                                  </div>
                                ))}
                              </div>
                            )}

                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                data-testid="pc-intl-camp-training-btn"
                                disabled={intl.nationalCampTrainedWeek === activeCallUp.windowWeekNumber}
                                onClick={handleNationalCampTraining}
                                className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-sky-100 hover:bg-sky-500/30 disabled:opacity-50 cursor-pointer"
                              >
                                <Dumbbell className="h-4 w-4 shrink-0" />
                                <span>
                                  {intl.nationalCampTrainedWeek === activeCallUp.windowWeekNumber
                                    ? 'National Camp Complete ✓'
                                    : 'National Camp Training'}
                                </span>
                              </button>

                              {isTodayMatchDay && todayDay?.fixture?.isInternational ? (
                                <button
                                  type="button"
                                  data-testid="pc-intl-play-match-btn"
                                  onClick={() => (onPlayInternationalMatch ?? onPlayNextMatch)()}
                                  className="flex-1 min-h-[48px] flex items-center justify-center gap-2 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-5 py-2.5 font-display text-xl font-extrabold tracking-wider text-white shadow-[0_4px_0_#0b4512] hover:brightness-105 cursor-pointer"
                                >
                                  <Play className="h-5 w-5 fill-white shrink-0" />
                                  <span>
                                    PLAY INTERNATIONAL MATCH ({activeCallUp.nationalTeamCode} vs{' '}
                                    {activeCallUp.opponentCode})
                                  </span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  data-testid="pc-intl-open-calendar-btn"
                                  onClick={() => setActiveNavTab('calendar')}
                                  className="flex-1 min-h-[44px] flex items-center justify-center gap-2 rounded-xl border-2 border-amber-300/75 bg-gradient-to-b from-amber-400 to-amber-600 px-4 py-2 font-display text-base font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_3px_0_#78350f] hover:brightness-105 cursor-pointer"
                                >
                                  <Calendar className="h-4 w-4 shrink-0" />
                                  <span>
                                    Scheduled Week {activeCallUp.windowWeekNumber} · Open Calendar
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Row 2: Separate International Statistics + Tournaments & International Career History */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* Separate International Statistics (6 cols) */}
                  <div
                    data-testid="pc-intl-stats-card"
                    className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                      <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-300">
                        <Trophy className="h-4 w-4 text-amber-300" />
                        <span>International Statistics (Separate From Club)</span>
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {intl.nationalTeamName ?? player.nationality}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2.5">
                        <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                          Total Caps
                        </span>
                        <span
                          data-testid="pc-intl-stat-caps"
                          className="font-clock text-2xl font-black text-white tabular-nums"
                        >
                          {intl.stats.caps}
                        </span>
                        <span className="block text-[10px] font-semibold text-slate-400 tabular-nums">
                          {intl.stats.starts} Starts · {intl.stats.subAppearances} Subs
                        </span>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2.5">
                        <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                          Intl Goals
                        </span>
                        <span
                          data-testid="pc-intl-stat-goals"
                          className="font-clock text-2xl font-black text-emerald-300 tabular-nums"
                        >
                          {intl.stats.goals}
                        </span>
                        <span className="block text-[10px] font-semibold text-slate-400 tabular-nums">
                          {intl.stats.assists} Assists
                        </span>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2.5">
                        <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                          Intl Avg Rating
                        </span>
                        <span
                          data-testid="pc-intl-stat-rating"
                          className="font-clock text-2xl font-black text-sky-300 tabular-nums"
                        >
                          {intl.stats.averageRating != null
                            ? intl.stats.averageRating.toFixed(1)
                            : '—'}
                        </span>
                        <span className="block text-[10px] font-semibold text-slate-400 tabular-nums">
                          {intl.stats.minutesPlayed}&apos; Played
                        </span>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2.5">
                        <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                          {isGk ? 'Clean Sheets' : 'Intl Assists'}
                        </span>
                        <span
                          data-testid="pc-intl-stat-cs-or-assists"
                          className="font-clock text-2xl font-black text-amber-300 tabular-nums"
                        >
                          {isGk ? intl.stats.cleanSheets : intl.stats.assists}
                        </span>
                        <span className="block text-[10px] font-semibold text-slate-400">
                          {isGk ? `${intl.stats.saves} Saves` : 'Created'}
                        </span>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2.5">
                        <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                          Tournament Apps
                        </span>
                        <span
                          data-testid="pc-intl-stat-tournament-apps"
                          className="font-clock text-2xl font-black text-white tabular-nums"
                        >
                          {intl.stats.tournamentAppearances}
                        </span>
                        <span className="block text-[10px] font-semibold text-slate-400">
                          Competitive Fixtures
                        </span>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2.5">
                        <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                          Intl Trophies
                        </span>
                        <span
                          data-testid="pc-intl-stat-trophies"
                          className="font-clock text-2xl font-black text-amber-300 tabular-nums"
                        >
                          {intl.stats.trophiesWon}
                        </span>
                        <span className="block text-[10px] font-semibold text-slate-400">
                          Major Honours
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* International Career History, Tournaments & Achievements (6 cols) */}
                  <div
                    data-testid="pc-intl-history-card"
                    className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                      <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                        <Award className="h-4 w-4" />
                        <span>International Tournaments &amp; Achievements</span>
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {intl.tournaments.length} Tournaments · {intl.achievements.length} Honours
                      </span>
                    </div>

                    {/* Tournaments Participated In */}
                    {intl.tournaments.length > 0 ? (
                      <div className="space-y-1.5">
                        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                          Tournaments Participated In
                        </span>
                        {intl.tournaments.map((t) => (
                          <div
                            key={`${t.competitionId}-${t.seasonLabel}`}
                            data-testid={`pc-intl-tournament-${t.competitionId}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0d1c34] px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-bold text-white">{t.competitionName}</span>{' '}
                              <span className="text-slate-400">({t.seasonLabel})</span>
                              <p className="text-[11px] font-semibold text-sky-200">
                                Stage: {t.bestStageReached}
                                {t.wonTrophy ? ' · 🏆 Champions' : ''}
                              </p>
                            </div>
                            <div className="font-clock text-xs font-black text-emerald-300 tabular-nums">
                              {t.appearances} Apps ·{' '}
                              {isGk ? `${t.cleanSheets} CS` : `${t.goals}G ${t.assists}A`}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-white/12 bg-[#0d1c34]/60 p-3 text-center text-xs font-semibold text-slate-400">
                        No international tournament appearances recorded yet. Accept an international call-up and play your debut to begin your tournament record.
                      </div>
                    )}

                    {/* International Achievements */}
                    {intl.achievements.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                          International Achievements
                        </span>
                        <div className="space-y-1.5 max-h-[130px] overflow-y-auto pr-1">
                          {intl.achievements.map((ach) => (
                            <div
                              key={ach.id}
                              data-testid={`pc-intl-achievement-${ach.id}`}
                              className="rounded-xl border border-amber-400/35 bg-amber-500/12 px-3 py-2 text-xs"
                            >
                              <div className="flex items-center justify-between font-extrabold text-amber-200">
                                <span>{ach.title}</span>
                                <span className="text-[10px] text-slate-300">{ach.earnedAt}</span>
                              </div>
                              <p className="mt-0.5 text-[11px] font-medium text-slate-200">
                                {ach.description}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <PlayerCareerInternationalHub save={save} />
            </section>
          )}
          </>
          )}

          {/* Bottom Row: Real Career Statistics + Recent Matches */}
          {activeNavTab === 'career_stats' && (
          <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Career Statistics (6 cols) */}
            <section
              data-testid="pc-dashboard-stats"
              className="lg:col-span-6 overflow-hidden rounded-2xl border-2 border-white/20 bg-[#0b182e]/95 shadow-[0_14px_34px_rgba(4,12,28,0.58)]"
            >
              <div className="border-b border-white/12 bg-[#102342] px-4 py-3 flex items-center justify-between">
                <h2 className="font-display text-xl font-extrabold tracking-wider text-white">
                  CAREER STATISTICS
                </h2>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {save.seasonLabel} Season
                </span>
              </div>

              <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                    Appearances
                  </span>
                  <span
                    data-testid="pc-stat-appearances"
                    className="font-clock text-2xl font-black text-white tabular-nums"
                  >
                    {stats.appearances}
                  </span>
                  <span className="block text-[10px] font-semibold text-slate-400 tabular-nums">
                    {stats.starts} Starts · {stats.subAppearances} Sub On · {stats.subbedOffCount ?? 0} Sub Off
                  </span>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                    Minutes &amp; Availability
                  </span>
                  <span className="font-clock text-2xl font-black text-white tabular-nums">
                    {stats.minutesPlayed}&apos;
                  </span>
                  <span className="block text-[10px] font-semibold text-slate-400 tabular-nums">
                    {stats.injuriesSustained ?? 0} Injuries · {stats.daysUnavailable ?? 0}d Out
                  </span>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                    Avg Rating
                  </span>
                  <span
                    data-testid="pc-stat-avg-rating"
                    className="font-clock text-2xl font-black text-sky-300 tabular-nums"
                  >
                    {stats.averageRating != null ? stats.averageRating.toFixed(1) : '—'}
                  </span>
                  <span className="block text-[10px] font-semibold text-slate-400">
                    {stats.lastMatchRating != null
                      ? `Last: ${stats.lastMatchRating.toFixed(1)}`
                      : 'No matches yet'}
                  </span>
                </div>

                {isGk ? (
                  <>
                    <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Saves
                      </span>
                      <span className="font-clock text-2xl font-black text-emerald-300 tabular-nums">
                        {stats.saves}
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Clean Sheets
                      </span>
                      <span className="font-clock text-2xl font-black text-amber-300 tabular-nums">
                        {stats.cleanSheets}
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Passes Comp
                      </span>
                      <span className="font-clock text-2xl font-black text-white tabular-nums">
                        {stats.passesCompleted}
                      </span>
                    </div>
                  </>
                ) : isDefender ? (
                  <>
                    <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Tackles Won
                      </span>
                      <span className="font-clock text-2xl font-black text-emerald-300 tabular-nums">
                        {stats.tacklesWon}
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Interceptions
                      </span>
                      <span className="font-clock text-2xl font-black text-sky-300 tabular-nums">
                        {stats.interceptions}
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Goals / Assists
                      </span>
                      <span className="font-clock text-2xl font-black text-white tabular-nums">
                        {stats.goals} / {stats.assists}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Goals
                      </span>
                      <span
                        data-testid="pc-stat-goals"
                        className="font-clock text-2xl font-black text-emerald-300 tabular-nums"
                      >
                        {stats.goals}
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Assists
                      </span>
                      <span
                        data-testid="pc-stat-assists"
                        className="font-clock text-2xl font-black text-sky-300 tabular-nums"
                      >
                        {stats.assists}
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#091529] p-3">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Key Passes
                      </span>
                      <span className="font-clock text-2xl font-black text-amber-300 tabular-nums">
                        {stats.keyPasses}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* Recent Matches (6 cols) */}
            <section
              data-testid="pc-dashboard-recent-matches"
              className="lg:col-span-6 overflow-hidden rounded-2xl border-2 border-white/20 bg-[#0b182e]/95 shadow-[0_14px_34px_rgba(4,12,28,0.58)]"
            >
              <div className="border-b border-white/12 bg-[#102342] px-4 py-3 flex items-center justify-between">
                <h2 className="font-display text-xl font-extrabold tracking-wider text-white">
                  RECENT MATCHES
                </h2>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {save.recentMatches.length} Recorded
                </span>
              </div>

              <div className="p-4">
                {save.recentMatches.length === 0 ? (
                  <div
                    data-testid="pc-recent-matches-empty"
                    className="rounded-xl border border-dashed border-white/15 bg-[#091529]/70 px-4 py-8 text-center"
                  >
                    <p className="font-display text-lg font-extrabold text-white">
                      No Matches Played Yet
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-400">
                      Open Matchday Squad to play your debut and record your first performance rating.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                    {save.recentMatches.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#091529] px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-clock text-xs font-black ${
                              m.result === 'W'
                                ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                                : m.result === 'D'
                                  ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                                  : 'bg-rose-500/25 text-rose-300 border border-rose-400/40'
                            }`}
                          >
                            {m.result}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs sm:text-sm font-extrabold text-white">
                              vs {m.opponentName}{' '}
                              <span className="font-clock text-sky-200 tabular-nums">
                                ({m.homeScore}–{m.awayScore})
                              </span>
                            </p>
                            <p className="text-[11px] font-semibold text-slate-400 tabular-nums">
                              {m.minutesPlayed}&apos; {m.startedMatch ? 'Starter' : 'Sub'}
                              {isGk
                                ? ` · ${m.saves} SV`
                                : ` · ${m.goals}G ${m.assists}A`}
                              {` · ${m.objectivesCompleted}/${m.objectivesTotal} Obj`}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-lg border px-2 py-1 font-clock text-sm font-black tabular-nums ${getMatchRatingBadgeClass(
                            m.rating
                          )}`}
                        >
                          {m.rating.toFixed(1)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* ===================================================================== */}
          {/* PHASE 7: TROPHY CABINET, CAREER RECORDS, SEASON HISTORY, LEGACY & RETIREMENT */}
          {/* ===================================================================== */}
          <section
            data-testid="pc-dashboard-phase7-legacy-hub"
            className="overflow-hidden rounded-[22px] border-[3px] border-amber-400/80 bg-[#0d1c34]/96 shadow-[0_18px_44px_rgba(4,12,28,0.68)] ring-2 ring-amber-500/40"
          >
            <div
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5"
              style={{
                background: 'linear-gradient(180deg, #d97706 0%, #92400e 100%)',
                borderBottom: '2px solid rgba(69, 26, 3, 0.65)',
              }}
            >
              <div className="flex items-center gap-2.5">
                <Trophy className="h-5 w-5 text-amber-200 shrink-0" />
                <div>
                  <h2
                    className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none"
                    style={{ textShadow: '0 2px 0 #451a03' }}
                  >
                    AWARDS, TROPHY CABINET, CAREER LEGACY & RETIREMENT
                  </h2>
                  <p className="mt-0.5 text-[11px] font-semibold text-amber-100/90">
                    All honours, records, and seasonal milestones are calculated strictly from your actual career performances and saved offline.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="pc-legacy-tier-badge"
                  className="rounded-xl border border-amber-200/50 bg-black/30 px-3 py-1 font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-amber-200"
                >
                  {legacySummary.legacyTier}
                </span>
                <span
                  data-testid="pc-legacy-score-badge"
                  className="rounded-xl border border-white/25 bg-black/25 px-2.5 py-1 font-clock text-xs font-black text-white tabular-nums"
                >
                  Legacy {legacySummary.legacyScore} pts
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-6">
              {/* 1. CAREER LEGACY OVERVIEW & PERSONAL RECORDS */}
              <div
                data-testid="pc-legacy-overview-panel"
                className="rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-300" />
                    <h3 className="font-display text-lg font-extrabold tracking-wider text-white uppercase">
                      Career Legacy Overview
                    </h3>
                  </div>
                  <span className="text-xs font-bold text-slate-300">
                    {legacySummary.internationalAchievementsSummary}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-3">
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                      Clubs Represented
                    </span>
                    <span
                      data-testid="pc-legacy-total-clubs"
                      className="font-clock text-2xl font-black text-white tabular-nums"
                    >
                      {legacySummary.totalClubsRepresented}
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-3">
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                      Major Trophies
                    </span>
                    <span
                      data-testid="pc-legacy-total-trophies"
                      className="font-clock text-2xl font-black text-amber-300 tabular-nums"
                    >
                      {legacySummary.totalTrophies}
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-3">
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                      Individual Awards
                    </span>
                    <span
                      data-testid="pc-legacy-total-awards"
                      className="font-clock text-2xl font-black text-emerald-300 tabular-nums"
                    >
                      {legacySummary.totalIndividualAwards}
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-3">
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                      Career Appearances
                    </span>
                    <span
                      data-testid="pc-legacy-total-apps"
                      className="font-clock text-2xl font-black text-white tabular-nums"
                    >
                      {legacySummary.careerAppearances}
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-3">
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                      Career Goals & Assists
                    </span>
                    <span
                      data-testid="pc-legacy-goals-assists"
                      className="font-clock text-2xl font-black text-sky-300 tabular-nums"
                    >
                      {legacySummary.careerGoals}G / {legacySummary.careerAssists}A
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-3">
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                      Peak OVR / Best Rating
                    </span>
                    <span
                      data-testid="pc-legacy-peak-ovr"
                      className="font-clock text-2xl font-black text-amber-200 tabular-nums"
                    >
                      {legacySummary.personalRecords.highestOverallReached} OVR
                      {legacySummary.personalRecords.highestSingleMatchRating != null
                        ? ` · ${legacySummary.personalRecords.highestSingleMatchRating.toFixed(1)}`
                        : ''}
                    </span>
                  </div>
                </div>

                {/* Best Season, Most Successful Club & Personal Records */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="rounded-xl border border-white/10 bg-[#0d1c34]/80 p-3">
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                      Best Season
                    </span>
                    {legacySummary.bestSeason ? (
                      <div className="mt-1">
                        <p className="text-sm font-extrabold text-white">
                          {legacySummary.bestSeason.seasonLabel} · {legacySummary.bestSeason.clubName}
                        </p>
                        <p className="mt-0.5 font-clock text-xs font-bold text-slate-300 tabular-nums">
                          {legacySummary.bestSeason.appearances} Apps · {legacySummary.bestSeason.goals}G ·{' '}
                          {legacySummary.bestSeason.assists}A · {legacySummary.bestSeason.cleanSheets} CS
                          {legacySummary.bestSeason.averageRating != null
                            ? ` · ${legacySummary.bestSeason.averageRating.toFixed(1)} Avg`
                            : ''}
                        </p>
                      </div>
                    ) : (
                      <p className="mt-1 text-xs font-semibold text-slate-400">
                        Play matches to establish your benchmark season.
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-white/10 bg-[#0d1c34]/80 p-3">
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                      Most Successful Club
                    </span>
                    {legacySummary.mostSuccessfulClub ? (
                      <div className="mt-1">
                        <p className="text-sm font-extrabold text-white">
                          {legacySummary.mostSuccessfulClub.clubName}{' '}
                          <span className="text-xs font-semibold text-slate-400">
                            ({legacySummary.mostSuccessfulClub.leagueName})
                          </span>
                        </p>
                        <p className="mt-0.5 font-clock text-xs font-bold text-slate-300 tabular-nums">
                          {legacySummary.mostSuccessfulClub.appearances} Apps ·{' '}
                          {legacySummary.mostSuccessfulClub.goals}G ·{' '}
                          {legacySummary.mostSuccessfulClub.assists}A ·{' '}
                          {legacySummary.mostSuccessfulClub.trophiesCount} Trophies
                        </p>
                      </div>
                    ) : (
                      <p className="mt-1 text-xs font-semibold text-slate-400">
                        No club appearances recorded yet.
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-white/10 bg-[#0d1c34]/80 p-3">
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                      Personal Career Records
                    </span>
                    <p className="mt-1 font-clock text-xs font-bold text-slate-200 tabular-nums">
                      Best Season Goals: {legacySummary.personalRecords.mostGoalsInASeason} · Assists:{' '}
                      {legacySummary.personalRecords.mostAssistsInASeason} · Clean Sheets:{' '}
                      {legacySummary.personalRecords.mostCleanSheetsInASeason}
                    </p>
                    <p className="mt-0.5 font-clock text-[11px] font-semibold text-amber-200 tabular-nums">
                      Ballon d&apos;Or: {legacySummary.personalRecords.ballonDorCount} · Golden Boot:{' '}
                      {legacySummary.personalRecords.goldenBootCount} · POTM:{' '}
                      {legacySummary.personalRecords.playerOfTheMatchCount}
                    </p>
                  </div>
                </div>
              </div>

              {/* 2. TROPHY CABINET & INDIVIDUAL AWARDS */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Trophy Cabinet (6 cols) */}
                <div
                  data-testid="pc-trophy-cabinet"
                  className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <div className="flex items-center gap-2">
                      <Trophy className="h-4 w-4 text-amber-300" />
                      <h3 className="font-display text-lg font-extrabold tracking-wider text-white uppercase">
                        Trophy Cabinet ({legacy?.trophyCabinet.length ?? 0})
                      </h3>
                    </div>
                    <span className="text-[11px] font-bold text-slate-400">
                      League · Domestic Cup · Continental · International
                    </span>
                  </div>

                  {(legacy?.trophyCabinet.length ?? 0) === 0 ? (
                    <div
                      data-testid="pc-trophy-cabinet-empty"
                      className="rounded-xl border border-dashed border-white/15 bg-[#0d1c34]/60 px-4 py-6 text-center"
                    >
                      <p className="font-display text-base font-extrabold text-white">
                        No Team Trophies Won Yet
                      </p>
                      <p className="mt-1 text-xs font-semibold text-slate-400">
                        Win League Titles, Domestic Cups, Continental Club Trophies, and International Finals on the pitch to fill your Trophy Cabinet.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                      {legacy?.trophyCabinet.map((trophy) => (
                        <div
                          key={trophy.id}
                          data-testid={`pc-trophy-item-${trophy.category}`}
                          className="rounded-xl border border-amber-400/35 bg-[#0d1c34] p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-display text-base font-extrabold text-amber-300">
                              {trophy.trophyName}
                            </span>
                            <span className="rounded bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-200">
                              {trophy.seasonLabel} · {trophy.teamName}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-semibold text-slate-300">
                            {trophy.summary}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Individual Awards (6 cols) */}
                <div
                  data-testid="pc-individual-awards-panel"
                  className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 text-emerald-300" />
                      <h3 className="font-display text-lg font-extrabold tracking-wider text-white uppercase">
                        Individual Awards ({legacy?.individualAwards.length ?? 0})
                      </h3>
                    </div>
                    <span className="text-[11px] font-bold text-slate-400">
                      {INDIVIDUAL_AWARD_DEFINITIONS.length} Official Award Categories
                    </span>
                  </div>

                  {/* Available Award Badges with Earned Count */}
                  <div className="flex flex-wrap gap-1.5">
                    {INDIVIDUAL_AWARD_DEFINITIONS.map((def) => {
                      const count = (legacy?.individualAwards ?? []).filter(
                        (a) => a.awardId === def.id
                      ).length;
                      return (
                        <span
                          key={def.id}
                          title={def.description}
                          className={`rounded-lg border px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider ${
                            count > 0
                              ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                              : 'border-white/10 bg-white/5 text-slate-400'
                          }`}
                        >
                          {def.shortName} {count > 0 ? `×${count}` : ''}
                        </span>
                      );
                    })}
                  </div>

                  {(legacy?.individualAwards.length ?? 0) === 0 ? (
                    <div
                      data-testid="pc-individual-awards-empty"
                      className="rounded-xl border border-dashed border-white/15 bg-[#0d1c34]/60 px-4 py-5 text-center"
                    >
                      <p className="font-display text-base font-extrabold text-white">
                        No Individual Awards Earned Yet
                      </p>
                      <p className="mt-1 text-xs font-semibold text-slate-400">
                        Deliver high match ratings and decisive goals, assists, saves, or tackles to win Player of the Match, Golden Boot, Positional Best, Player of the Season, and the Ballon d&apos;Or.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
                      {legacy?.individualAwards.map((award) => (
                        <div
                          key={award.id}
                          data-testid={`pc-award-item-${award.awardId}`}
                          className="rounded-xl border border-emerald-400/35 bg-[#0d1c34] p-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-display text-sm font-extrabold text-emerald-300">
                              {award.awardName}
                            </span>
                            <span className="text-[10px] font-extrabold uppercase text-sky-200">
                              {award.seasonLabel} · {award.clubOrNationName}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] font-semibold text-slate-300">
                            {award.citation}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 2B. END-OF-SEASON AWARD CEREMONIES (5 DISTINCT GALAS) */}
              <div
                data-testid="pc-award-ceremonies-panel"
                className="rounded-2xl border border-amber-400/35 bg-[#091529] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                      SEASON {legacy?.latestAwardCeremonies?.seasonLabel ?? save.seasonLabel} · 5 OFFICIAL GALAS
                    </div>
                    <h3 className="font-display text-lg font-extrabold tracking-wider text-white uppercase">
                      End-of-Season Award Ceremonies
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {legacy?.latestAwardCeremonies && (
                      <button
                        type="button"
                        data-testid="pc-open-all-ceremonies-btn"
                        onClick={() =>
                          setAwardsCeremonyModal({
                            seasonLabel: legacy.latestAwardCeremonies!.seasonLabel,
                          })
                        }
                        className="min-h-[42px] rounded-xl bg-amber-400 px-3.5 py-1.5 font-display text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-300 cursor-pointer"
                      >
                        Open Ceremonies Hub ({legacy.latestAwardCeremonies.invitedCeremonyIds.length}/5 Invited)
                      </button>
                    )}
                  </div>
                </div>

                {legacy?.latestAwardCeremonies ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    {legacy.latestAwardCeremonies.ceremonies.map((cer) => (
                      <div
                        key={cer.ceremonyId}
                        data-testid={`pc-ceremony-card-${cer.ceremonyId}`}
                        className="flex flex-col justify-between rounded-xl border border-white/14 bg-[#0d1c34] p-3 space-y-2.5"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: cer.accentColor }}
                            />
                            <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                              {cer.invitation.vipTier}
                            </span>
                          </div>
                          <div className="font-display text-sm font-extrabold text-white leading-snug">
                            {cer.ceremonyName}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-400">
                            {cer.venue} · {cer.hostCity}
                          </div>
                        </div>

                        <button
                          type="button"
                          data-testid={`pc-launch-ceremony-${cer.ceremonyId}`}
                          onClick={() =>
                            setAwardsCeremonyModal({
                              seasonLabel: legacy.latestAwardCeremonies!.seasonLabel,
                              initialCeremonyId: cer.ceremonyId,
                            })
                          }
                          className={`min-h-[40px] w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider cursor-pointer ${
                            cer.userInvited
                              ? 'border-amber-300/60 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                              : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                          }`}
                        >
                          {cer.invitation.attended
                            ? 'Revisit Gala'
                            : cer.userInvited
                              ? 'Attend Gala'
                              : 'View Results'}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs font-semibold text-slate-300">
                    Finish a season to unlock your official end-of-season award ceremony invitations, red carpet arrivals, shortlists, and trophy reveals across all 5 galas.
                  </p>
                )}
              </div>

              {/* 3. COMBINED CAREER RECORDS (Club vs International vs Career Totals) */}
              <div
                data-testid="pc-combined-career-records"
                className="rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <h3 className="font-display text-lg font-extrabold tracking-wider text-white uppercase">
                    All-Time Career Records (Club · International · Combined Totals)
                  </h3>
                  <span className="text-[11px] font-semibold text-slate-400">
                    Separate club & international records with unified career totals
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        <th className="py-2 pr-3">Competition Scope</th>
                        <th className="py-2 px-2">Apps (Starts / Subs)</th>
                        <th className="py-2 px-2">Minutes</th>
                        <th className="py-2 px-2">Goals</th>
                        <th className="py-2 px-2">Assists</th>
                        <th className="py-2 px-2">Clean Sheets</th>
                        <th className="py-2 px-2">Saves</th>
                        <th className="py-2 px-2">Avg Rating</th>
                        <th className="py-2 pl-2">Trophies</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8 font-clock font-bold">
                      <tr>
                        <td className="py-2.5 pr-3 font-sans font-extrabold text-sky-300">
                          Club Career
                        </td>
                        <td className="py-2.5 px-2 text-white tabular-nums">
                          {combinedRecords.club.appearances} ({combinedRecords.club.starts} /{' '}
                          {combinedRecords.club.subAppearances})
                        </td>
                        <td className="py-2.5 px-2 text-slate-200 tabular-nums">
                          {combinedRecords.club.minutesPlayed}&apos;
                        </td>
                        <td className="py-2.5 px-2 text-emerald-300 tabular-nums">
                          {combinedRecords.club.goals}
                        </td>
                        <td className="py-2.5 px-2 text-sky-200 tabular-nums">
                          {combinedRecords.club.assists}
                        </td>
                        <td className="py-2.5 px-2 text-amber-200 tabular-nums">
                          {combinedRecords.club.cleanSheets}
                        </td>
                        <td className="py-2.5 px-2 text-slate-200 tabular-nums">
                          {combinedRecords.club.saves}
                        </td>
                        <td className="py-2.5 px-2 text-sky-300 tabular-nums">
                          {combinedRecords.club.averageRating != null
                            ? combinedRecords.club.averageRating.toFixed(1)
                            : '—'}
                        </td>
                        <td className="py-2.5 pl-2 text-amber-300 tabular-nums">
                          {combinedRecords.club.trophies}
                        </td>
                      </tr>

                      <tr>
                        <td className="py-2.5 pr-3 font-sans font-extrabold text-emerald-300">
                          International ({intl?.nationalTeamName ?? player.nationality})
                        </td>
                        <td className="py-2.5 px-2 text-white tabular-nums">
                          {combinedRecords.international.caps} ({combinedRecords.international.starts} /{' '}
                          {combinedRecords.international.subAppearances})
                        </td>
                        <td className="py-2.5 px-2 text-slate-200 tabular-nums">
                          {combinedRecords.international.minutesPlayed}&apos;
                        </td>
                        <td className="py-2.5 px-2 text-emerald-300 tabular-nums">
                          {combinedRecords.international.goals}
                        </td>
                        <td className="py-2.5 px-2 text-sky-200 tabular-nums">
                          {combinedRecords.international.assists}
                        </td>
                        <td className="py-2.5 px-2 text-amber-200 tabular-nums">
                          {combinedRecords.international.cleanSheets}
                        </td>
                        <td className="py-2.5 px-2 text-slate-200 tabular-nums">
                          {combinedRecords.international.saves}
                        </td>
                        <td className="py-2.5 px-2 text-sky-300 tabular-nums">
                          {combinedRecords.international.averageRating != null
                            ? combinedRecords.international.averageRating.toFixed(1)
                            : '—'}
                        </td>
                        <td className="py-2.5 pl-2 text-amber-300 tabular-nums">
                          {combinedRecords.international.trophies}
                        </td>
                      </tr>

                      <tr className="bg-white/5 text-white">
                        <td className="py-2.5 pr-3 font-sans font-extrabold text-amber-300">
                          Combined Career Totals
                        </td>
                        <td
                          data-testid="pc-records-total-apps"
                          className="py-2.5 px-2 font-black tabular-nums"
                        >
                          {combinedRecords.totals.appearances} ({combinedRecords.totals.starts} /{' '}
                          {combinedRecords.totals.subAppearances})
                        </td>
                        <td className="py-2.5 px-2 font-black tabular-nums">
                          {combinedRecords.totals.minutesPlayed}&apos;
                        </td>
                        <td
                          data-testid="pc-records-total-goals"
                          className="py-2.5 px-2 font-black text-emerald-300 tabular-nums"
                        >
                          {combinedRecords.totals.goals}
                        </td>
                        <td
                          data-testid="pc-records-total-assists"
                          className="py-2.5 px-2 font-black text-sky-300 tabular-nums"
                        >
                          {combinedRecords.totals.assists}
                        </td>
                        <td className="py-2.5 px-2 font-black text-amber-200 tabular-nums">
                          {combinedRecords.totals.cleanSheets}
                        </td>
                        <td className="py-2.5 px-2 font-black tabular-nums">
                          {combinedRecords.totals.saves}
                        </td>
                        <td className="py-2.5 px-2 font-black text-sky-300 tabular-nums">
                          {combinedRecords.totals.averageRating != null
                            ? combinedRecords.totals.averageRating.toFixed(1)
                            : '—'}
                        </td>
                        <td className="py-2.5 pl-2 font-black text-amber-300 tabular-nums">
                          {combinedRecords.totals.trophies} ({combinedRecords.totals.individualAwards} Awards)
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 4. SEASON-BY-SEASON HISTORY & SEASON CONCLUSION */}
              <div
                data-testid="pc-season-history-panel"
                className="rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div>
                    <h3 className="font-display text-lg font-extrabold tracking-wider text-white uppercase">
                      Season-by-Season Career History ({legacy?.seasonHistory.length ?? 0} Completed)
                    </h3>
                    <p className="text-[11px] font-semibold text-slate-400">
                      Active Season {save.seasonLabel}: {legacy?.activeSeasonStats.appearances ?? 0} Club Apps ·{' '}
                      {legacy?.activeSeasonStats.goals ?? 0}G · {legacy?.activeSeasonStats.assists ?? 0}A ·{' '}
                      {legacy?.activeSeasonStats.internationalCaps ?? 0} Int&apos;l Caps
                      {legacy &&
                      ((legacy.promotions ?? 0) > 0 ||
                        (legacy.relegations ?? 0) > 0 ||
                        (legacy.leagueTitles ?? 0) > 0)
                        ? ` · ${legacy.leagueTitles ?? 0} Titles · ${legacy.promotions ?? 0} Promotions · ${legacy.relegations ?? 0} Relegations`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {save.seasonWorld?.lastPyramidReport && (
                      <button
                        type="button"
                        data-testid="pc-view-pyramid-summary-btn"
                        onClick={() =>
                          setEndOfSeasonModal({
                            report: save.seasonWorld!.lastPyramidReport!,
                            completedSeason: legacy?.seasonHistory[0] ?? null,
                          })
                        }
                        className="rounded-xl border border-sky-300/60 bg-sky-500/20 px-3 py-2 font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-sky-100 hover:bg-sky-500/30 cursor-pointer"
                      >
                        Last Season Pyramid Summary
                      </button>
                    )}

                    {!isRetired && (
                      <button
                        type="button"
                        data-testid="pc-complete-season-btn"
                        onClick={handleCompleteSeason}
                        className="rounded-xl border-2 border-amber-300/70 bg-gradient-to-b from-amber-400 to-amber-500 px-3.5 py-2 font-display text-sm font-extrabold uppercase tracking-wider text-slate-950 shadow hover:brightness-105 cursor-pointer"
                      >
                        Complete Season {save.seasonLabel} & Evaluate Season Awards
                      </button>
                    )}
                  </div>
                </div>

                {(legacy?.seasonHistory.length ?? 0) === 0 ? (
                  <div
                    data-testid="pc-season-history-empty"
                    className="rounded-xl border border-dashed border-white/15 bg-[#0d1c34]/60 px-4 py-5 text-center"
                  >
                    <p className="font-display text-base font-extrabold text-white">
                      Season {save.seasonLabel} In Progress
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-400">
                      Play matches during the campaign, then click &ldquo;Complete Season {save.seasonLabel} &amp; Evaluate Season Awards&rdquo; to evaluate end-of-season trophies, promotions, relegations, and play-offs.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {legacy?.seasonHistory.map((s) => (
                      <div
                        key={s.seasonId}
                        data-testid={`pc-season-history-row-${s.seasonLabel}`}
                        className="rounded-xl border border-white/12 bg-[#0d1c34] p-3 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 font-clock text-xs font-black text-amber-200">
                              {s.seasonLabel}
                            </span>
                            <span className="text-sm font-extrabold text-white">
                              {s.clubName}
                            </span>
                            <span className="text-xs font-semibold text-slate-400">
                              ({s.leagueName}
                              {s.finalLeaguePosition ? ` #${s.finalLeaguePosition}` : ''}) · Age {s.playerAge} · {s.overallAtEnd} OVR
                            </span>
                            {s.divisionOutcome && s.divisionOutcome !== 'survived' && (
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                                  s.divisionOutcome === 'champion'
                                    ? 'border-amber-300/60 bg-amber-400/20 text-amber-200'
                                    : s.divisionOutcome === 'promoted_auto' ||
                                        s.divisionOutcome === 'promoted_playoff'
                                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                                      : s.divisionOutcome === 'playoff_finalist'
                                        ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                                        : 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                                }`}
                              >
                                {s.divisionOutcome === 'champion'
                                  ? 'Champions'
                                  : s.divisionOutcome === 'promoted_auto'
                                    ? 'Promoted'
                                    : s.divisionOutcome === 'promoted_playoff'
                                      ? 'Play-off Winners'
                                      : s.divisionOutcome === 'relegated_playoff'
                                        ? 'Relegated (PO)'
                                        : s.divisionOutcome === 'relegated_auto'
                                          ? 'Relegated'
                                          : 'Play-off'}
                              </span>
                            )}
                          </div>

                          <span className="font-clock text-xs font-bold text-sky-200 tabular-nums">
                            {s.appearances} Apps ({s.wins}W-{s.draws}D-{s.losses}L) · {s.goals}G ·{' '}
                            {s.assists}A · {s.cleanSheets} CS · Avg{' '}
                            {s.averageRating != null ? s.averageRating.toFixed(1) : '—'}
                          </span>
                        </div>

                        {s.promotionRelegationNote && (
                          <div className="text-[11px] font-semibold text-sky-200/90">
                            {s.promotionRelegationNote}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-300">
                          <span>
                            International ({s.internationalSummary.nationalTeamName}):{' '}
                            {s.internationalSummary.caps} Caps, {s.internationalSummary.goals}G,{' '}
                            {s.internationalSummary.assists}A
                          </span>
                          <span>
                            Trophies: {s.trophiesWon.length > 0 ? s.trophiesWon.map((t) => t.trophyName).join(', ') : 'None'} ·{' '}
                            Awards:{' '}
                            {s.individualAwardsWon.length > 0
                              ? s.individualAwardsWon.map((a) => a.awardName).join(', ')
                              : 'None'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 5. VOLUNTARY RETIREMENT SYSTEM */}
              <div
                data-testid="pc-retirement-system-panel"
                className="rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                      Career Phase: {retirementEligibility.recommendedPhase}
                    </span>
                    <h3 className="font-display text-lg font-extrabold tracking-wider text-white uppercase">
                      {isRetired
                        ? 'Career Officially Retired — Final Report Locked In'
                        : 'Career Retirement Decision'}
                    </h3>
                  </div>

                  {!isRetired && (
                    <button
                      type="button"
                      data-testid="pc-announce-retirement-btn"
                      disabled={!retirementEligibility.canRetire}
                      onClick={() => setConfirmRetirement(true)}
                      className={`rounded-xl border px-3.5 py-2 font-display text-sm font-extrabold uppercase tracking-wider transition-all ${
                        retirementEligibility.canRetire
                          ? 'border-rose-400/65 bg-rose-500/25 text-rose-100 hover:bg-rose-500/35 cursor-pointer'
                          : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      Announce Career Retirement
                    </button>
                  )}
                </div>

                <p
                  data-testid="pc-retirement-eligibility-reason"
                  className="text-xs font-semibold text-slate-300"
                >
                  {retirementEligibility.eligibilityReason}
                </p>
                <p className="text-[11px] font-semibold text-slate-400">
                  {retirementEligibility.circumstanceAdvisory}
                </p>

                {confirmRetirement && !isRetired && (
                  <div
                    role="alertdialog"
                    aria-label="Confirm career retirement"
                    data-testid="pc-retirement-confirm-dialog"
                    className="rounded-xl border border-rose-400/60 bg-rose-500/15 p-3.5 space-y-2.5"
                  >
                    <p className="text-xs sm:text-sm font-bold text-rose-100">
                      Are you sure you want to announce the retirement of{' '}
                      <strong className="text-white">{player.fullName}</strong> at age {player.age} ({player.overall} OVR)?
                      Your full career timeline, clubs represented, trophy cabinet, and records will be permanently preserved offline in your Final Career Report.
                    </p>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        data-testid="pc-retirement-cancel-btn"
                        onClick={() => setConfirmRetirement(false)}
                        className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-200 hover:bg-white/20 cursor-pointer"
                      >
                        Continue Playing Career
                      </button>
                      <button
                        type="button"
                        data-testid="pc-retirement-confirm-btn"
                        onClick={handleConfirmRetirePlayer}
                        className="rounded-lg border border-amber-300/80 bg-amber-400 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:brightness-105 cursor-pointer"
                      >
                        Confirm Official Retirement
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
          </>
          )}

          {activeNavTab === 'life' && (
            <PlayerCareerLifeView
              save={save}
              onPerformLifeAction={handlePerformLifeAction}
              onScheduleMediaInterview={handleScheduleMediaInterview}
            />
          )}

          {activeNavTab === 'lifestyle' && (
            <PlayerCareerLifestyleView
              save={save}
              onBuyItem={handleBuyLifestyleItem}
              onSellItem={handleSellLifestyleItem}
              onToggleRental={handleTogglePropertyRental}
              onUpdatePhoneSave={handlePhoneSaveUpdate}
            />
          )}
        </div>
      </div>

      {/* Interactive Contract Negotiation Modal */}
      {negotiationModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Interactive Contract Negotiation"
          data-testid="pc-negotiation-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34] shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
            <div
              className="flex items-center justify-between px-5 py-3.5"
              style={{
                background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
              }}
            >
              <div>
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-sky-100">
                  Contract Negotiation · Round {Math.min(3, negotiationModal.round)}/3
                </span>
                <h3 className="font-display text-xl font-extrabold tracking-wider text-white">
                  {negotiationModal.clubName}
                </h3>
              </div>
              <button
                type="button"
                data-testid="pc-neg-close-btn"
                onClick={() => setNegotiationModal(null)}
                className="min-h-[44px] rounded-xl border border-white/25 bg-black/25 px-3 py-1.5 text-xs font-extrabold uppercase text-white hover:bg-black/40 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Original vs Proposed Terms Diff */}
              <div className="rounded-xl border border-white/12 bg-[#091529] px-3.5 py-2.5 text-xs grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                    Opening Offer
                  </span>
                  <span className="font-clock font-bold text-slate-200 tabular-nums">
                    {formatEuroCurrency(negotiationModal.baselineSalary)}/wk ·{' '}
                    {negotiationModal.baselineDurationYears}y
                  </span>
                  <span className="block text-[11px] font-semibold text-slate-400">
                    {negotiationModal.baselineSquadRole}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-extrabold uppercase text-sky-300">
                    Your Proposal
                  </span>
                  <span className="font-clock font-black text-emerald-300 tabular-nums">
                    {formatEuroCurrency(negotiationModal.salary)}/wk (
                    {formatEuroCurrency(negotiationModal.salary * 52)}/yr)
                  </span>
                  <span className="block text-[11px] font-semibold text-white">
                    {negotiationModal.durationYears}y · {negotiationModal.squadRole}
                  </span>
                </div>
              </div>

              {/* Weekly Salary Demand */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-extrabold uppercase text-slate-300">
                  <span>Weekly Salary Demand</span>
                  <span className="font-clock text-base font-black text-emerald-300 tabular-nums">
                    {formatEuroCurrency(negotiationModal.salary)}/wk
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <button
                    type="button"
                    data-testid="pc-neg-salary-minus"
                    onClick={() =>
                      setNegotiationModal((m) =>
                        m ? { ...m, salary: Math.max(1_000, m.salary - 1_500) } : null
                      )
                    }
                    className="min-h-[44px] rounded-xl border border-white/20 bg-[#091529] font-clock text-xs font-black text-white hover:bg-[#13294b] cursor-pointer"
                  >
                    -€1.5k
                  </button>
                  <input
                    type="number"
                    data-testid="pc-neg-salary-input"
                    min={1000}
                    step={500}
                    value={negotiationModal.salary}
                    onChange={(e) => {
                      const v = Math.max(1000, Math.round(Number(e.target.value) || 1000));
                      setNegotiationModal((m) => (m ? { ...m, salary: v } : null));
                    }}
                    className="col-span-2 min-h-[44px] rounded-xl border border-white/25 bg-[#091529] px-3 text-center font-clock text-sm font-black text-white tabular-nums"
                  />
                  <button
                    type="button"
                    data-testid="pc-neg-salary-plus"
                    onClick={() =>
                      setNegotiationModal((m) =>
                        m ? { ...m, salary: m.salary + 1_500 } : null
                      )
                    }
                    className="min-h-[44px] rounded-xl border border-white/20 bg-[#091529] font-clock text-xs font-black text-white hover:bg-[#13294b] cursor-pointer"
                  >
                    +€1.5k
                  </button>
                </div>
              </div>

              {/* Contract Length */}
              <div className="space-y-1.5">
                <span className="block text-xs font-extrabold uppercase text-slate-300">
                  Contract Length (Years)
                </span>
                <div className="grid grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5].map((yrs) => (
                    <button
                      key={yrs}
                      type="button"
                      data-testid={`pc-neg-years-${yrs}`}
                      onClick={() =>
                        setNegotiationModal((m) => (m ? { ...m, durationYears: yrs } : null))
                      }
                      className={`min-h-[44px] rounded-xl border font-clock text-sm font-black cursor-pointer ${
                        negotiationModal.durationYears === yrs
                          ? 'border-amber-300 bg-amber-400 text-slate-950'
                          : 'border-white/18 bg-[#091529] text-white hover:bg-[#13294b]'
                      }`}
                    >
                      {yrs}y
                    </button>
                  ))}
                </div>
              </div>

              {/* Squad Role */}
              <div className="space-y-1.5">
                <span className="block text-xs font-extrabold uppercase text-slate-300">
                  Requested Squad Role
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      'First Team Prospect',
                      'Rotation Player',
                      'Squad Player',
                      'Development Prospect',
                    ] as CareerSquadRole[]
                  ).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() =>
                        setNegotiationModal((m) => (m ? { ...m, squadRole: role } : null))
                      }
                      className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-extrabold cursor-pointer ${
                        negotiationModal.squadRole === role
                          ? 'border-sky-300 bg-sky-500/30 text-white'
                          : 'border-white/16 bg-[#091529] text-slate-300 hover:bg-[#13294b]'
                      }`}
                    >
                      {role}
                    </button>
                  ))}
                </div>
              </div>

              {/* Signing Bonus & Release Clause Levers */}
              {negotiationModal.signingBonus !== undefined && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-white/12 bg-[#091529] p-2.5 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-400">
                      <span>Signing Bonus</span>
                      <span className="font-clock text-emerald-300 tabular-nums">
                        {formatEuroCurrency(negotiationModal.signingBonus ?? 0)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setNegotiationModal((m) =>
                            m
                              ? {
                                  ...m,
                                  signingBonus: Math.max(0, (m.signingBonus ?? 0) - 2_000),
                                }
                              : null
                          )
                        }
                        className="min-h-[44px] rounded-lg border border-white/15 bg-[#0d1c34] font-clock text-[11px] font-black text-white cursor-pointer"
                      >
                        -€2k
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setNegotiationModal((m) =>
                            m ? { ...m, signingBonus: (m.signingBonus ?? 0) + 2_000 } : null
                          )
                        }
                        className="min-h-[44px] rounded-lg border border-white/15 bg-[#0d1c34] font-clock text-[11px] font-black text-white cursor-pointer"
                      >
                        +€2k
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/12 bg-[#091529] p-2.5 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-400">
                      <span>Release Clause</span>
                      <span className="font-clock text-sky-300 tabular-nums">
                        {(negotiationModal.releaseClause ?? 0) > 0
                          ? formatTransferFee(negotiationModal.releaseClause ?? 0)
                          : 'None'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setNegotiationModal((m) =>
                            m
                              ? {
                                  ...m,
                                  releaseClause: Math.max(
                                    1_000_000,
                                    (m.releaseClause ?? 5_000_000) - 1_000_000
                                  ),
                                }
                              : null
                          )
                        }
                        className="min-h-[44px] rounded-lg border border-white/15 bg-[#0d1c34] font-clock text-[11px] font-black text-white cursor-pointer"
                      >
                        -€1M
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setNegotiationModal((m) =>
                            m
                              ? {
                                  ...m,
                                  releaseClause: (m.releaseClause ?? 5_000_000) + 1_000_000,
                                }
                              : null
                          )
                        }
                        className="min-h-[44px] rounded-lg border border-white/15 bg-[#0d1c34] font-clock text-[11px] font-black text-white cursor-pointer"
                      >
                        +€1M
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {negotiationModal.lastOutcome && (
                <div
                  data-testid="pc-neg-outcome-banner"
                  className={`rounded-xl border p-3 text-xs font-semibold ${
                    negotiationModal.lastOutcome.outcome === 'accepted'
                      ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-100'
                      : negotiationModal.lastOutcome.outcome === 'countered' ||
                          negotiationModal.lastOutcome.outcome === 'refused'
                        ? 'border-amber-400/55 bg-amber-500/15 text-amber-100'
                        : 'border-rose-400/55 bg-rose-500/15 text-rose-100'
                  }`}
                >
                  <span className="block font-extrabold uppercase tracking-wider mb-0.5">
                    Club Response:{' '}
                    {negotiationModal.lastOutcome.withdrawn
                      ? 'Offer Withdrawn'
                      : negotiationModal.lastOutcome.outcome === 'refused'
                        ? 'Demand Refused — Revise Offer'
                        : negotiationModal.lastOutcome.outcome}
                  </span>
                  <span>{negotiationModal.lastOutcome.clubResponseNote}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                {negotiationModal.lastOutcome?.outcome === 'accepted' ||
                negotiationModal.lastOutcome?.outcome === 'rejected' ||
                negotiationModal.lastOutcome?.withdrawn ? (
                  <button
                    type="button"
                    data-testid="pc-neg-done-btn"
                    onClick={() => setNegotiationModal(null)}
                    className="min-h-[46px] w-full rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] to-[#118b16] px-4 py-2 font-display text-lg font-extrabold tracking-wider text-white cursor-pointer"
                  >
                    DONE
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="pc-neg-submit-btn"
                    onClick={handleSubmitNegotiation}
                    className="min-h-[46px] w-full rounded-xl border-2 border-amber-300/80 bg-gradient-to-b from-amber-400 to-amber-600 px-4 py-2 font-display text-lg font-extrabold tracking-wider text-slate-950 cursor-pointer"
                  >
                    SUBMIT PROPOSAL TO CLUB
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Career Settings Modal (Active Difficulty + Confirmed Change) */}
      {showCareerSettingsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Career Settings"
          data-testid="pc-career-settings-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040a16]/85 p-3 sm:p-5"
        >
          <div className="flex max-h-[90vh] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl border-2 border-white/25 bg-[#0c1b33] shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/15 bg-[#112647] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Settings className="h-5 w-5 text-sky-300" />
                <div>
                  <h2 className="font-display text-xl font-extrabold tracking-wider text-white uppercase leading-none">
                    CAREER SETTINGS
                  </h2>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-300">
                    Current Match Difficulty:{' '}
                    <span
                      data-testid="pc-settings-current-difficulty"
                      className="text-amber-300 font-extrabold uppercase"
                    >
                      {activeDifficultyLabel}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="pc-settings-close-btn"
                onClick={() => {
                  setPendingDifficultyChange(null);
                  setShowCareerSettingsModal(false);
                }}
                aria-label="Close Career Settings"
                className="min-h-[40px] rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-extrabold text-slate-200 hover:bg-white/20 cursor-pointer"
              >
                CLOSE
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-5">
              <div className="space-y-3">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                    Career &amp; Match Difficulty (Club &amp; International)
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-slate-300">
                    Your saved difficulty applies automatically across match AI, squad selection, manager trust, contract negotiations, attribute progression, transfer offers, awards, and international call-ups without resetting your career progress.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CAREER_DIFFICULTY_OPTIONS.map((opt) => {
                    const isCurrent = activeCareerDifficulty === opt.id;
                    const isPending = pendingDifficultyChange === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`pc-settings-difficulty-opt-${opt.id}`}
                        onClick={() => {
                          if (opt.id === activeCareerDifficulty) {
                            setPendingDifficultyChange(null);
                          } else {
                            setPendingDifficultyChange(opt.id);
                          }
                        }}
                        className={`rounded-xl border-2 p-3 text-left transition-all cursor-pointer ${
                          isPending
                            ? 'border-amber-400 bg-amber-500/15'
                            : isCurrent
                              ? 'border-sky-400 bg-sky-500/18'
                              : 'border-white/14 bg-[#091529] hover:border-white/35'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-lg font-extrabold tracking-wide text-white">
                            {opt.label}
                          </span>
                          {isCurrent && (
                            <span className="rounded bg-sky-400 px-1.5 py-0.5 text-[10px] font-black uppercase text-[#071525]">
                              Active
                            </span>
                          )}
                          {isPending && !isCurrent && (
                            <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black uppercase text-[#071525]">
                              Selected
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] font-semibold text-slate-300 leading-snug">
                          {opt.tagline}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {pendingDifficultyChange && pendingDifficultyChange !== activeCareerDifficulty && (
                  <div
                    data-testid="pc-difficulty-confirm-dialog"
                    className="rounded-xl border-2 border-amber-400/60 bg-amber-500/12 p-3.5 space-y-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
                      <div className="text-xs text-amber-100 leading-relaxed">
                        <div className="font-extrabold uppercase tracking-wider text-amber-300">
                          Confirm Difficulty Change
                        </div>
                        <p className="mt-1 font-medium">
                          Changing difficulty from{' '}
                          <strong className="text-white">{activeDifficultyLabel}</strong> to{' '}
                          <strong className="text-white">
                            {getDifficultyDisplayLabel(pendingDifficultyChange)}
                          </strong>{' '}
                          will change the tactical challenge for all future club and national team matches in this career.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        data-testid="pc-difficulty-confirm-cancel-btn"
                        onClick={() => setPendingDifficultyChange(null)}
                        className="min-h-[38px] rounded-lg border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-200 hover:bg-white/20 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        data-testid="pc-difficulty-confirm-apply-btn"
                        onClick={handleConfirmDifficultyChange}
                        className="min-h-[38px] rounded-lg border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] to-[#118b16] px-4 py-1.5 font-display text-sm font-extrabold uppercase tracking-wider text-white hover:brightness-105 cursor-pointer"
                      >
                        Confirm Change
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div
                data-testid="pc-settings-celebration-section"
                className="border-t border-white/12 pt-4"
              >
                <CelebrationPickerPanel
                  compact
                  value={activeCareerCelebration}
                  onChange={handleChangeCareerCelebration}
                  subtitle="Choose your player's default goal celebration or Random for variety. You can also switch celebrations live right after scoring."
                />
              </div>

              <div
                data-testid="pc-settings-graphics-section"
                className="border-t border-white/12 pt-4"
              >
                <GraphicsSettingsPanel compact />
              </div>
            </div>
          </div>
        </div>
      )}

      <SmartphoneOverlay
        save={save}
        isOpen={phoneOpen && !trainingLaunch}
        disabled={Boolean(trainingLaunch)}
        hideFloatingButton={openWorldOpen}
        onOpen={() => {
          if (!trainingLaunch) setPhoneOpen(true);
        }}
        onClose={() => setPhoneOpen(false)}
        onUpdateSave={(nextSave) => handlePhoneSaveUpdate(nextSave)}
        onNavigateHubLocation={(tab, _locId: PlayerCareerWorldLocationId) => {
          setPhoneOpen(false);
          setOpenWorldOpen(false);
          setActiveNavTab(tab);
        }}
      />
      </Suspense>
    </div>
  );
};

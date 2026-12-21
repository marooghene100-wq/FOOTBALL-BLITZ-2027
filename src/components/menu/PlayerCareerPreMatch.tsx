import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  CloudRain,
  CloudSnow,
  Play,
  Shield,
  Sun,
  Target,
  UserCheck,
  Users,
} from 'lucide-react';
import { resolveTeamLineup } from '../../data/football/formations';
import {
  getOfflineLeagueById,
  getOfflineSquadForClub,
  loadLeagueSquadsFromLocalDb,
} from '../../data/football/offlineDb';
import { loadClubSquad } from '../../data/football/loader';
import {
  UEFA_COMPETITION_META,
  type UefaCompetitionId,
} from '../../data/football/uefaClubs';
import { getRatingColorClass } from '../../data/football/ratings';
import type { ClubMeta, PlayerRecord, ResolvedTeamLineup } from '../../data/football/types';
import {
  DURATION_OPTIONS,
  clubToVisualMeta,
  getDifficultyDisplayLabel,
  normalizeCareerDifficulty,
  realClubToClubDefinition,
  type DifficultyLevel,
} from '../../game/clubs';
import {
  getCareerRecentSelectionInputs,
  getCareerWorldSquadForClub,
  getManagerTrustTier,
  getPhysicalStatusSummary,
  type CareerPositionCode,
  type PlayerCareerSave,
} from '../../game/playerCareer';
import {
  applyCareerSubstitutionToLineup,
  selectCareerMatchdaySquad,
  simulateBenchSpellUntilSub,
  type BenchFirstHalfSimResult,
  type CareerMatchdaySelection,
} from '../../game/playerCareerClub';
import {
  loadNationalTeamSquadFromLocalDb,
  type InternationalCompetitionId,
} from '../../game/playerCareerInternational';
import { generatePositionObjectives } from '../../game/playerCareerMatch';
import { resolveCareerDayWeather } from '../../game/weather';
import { TeamCrest } from '../TeamCrest';
import { StadiumMenuBackdrop } from './StadiumMenuBackdrop';

export interface CareerMatchLaunchPayload {
  club: ClubMeta;
  opponent: ClubMeta;
  selection: CareerMatchdaySelection;
  liveBlueLineup: ResolvedTeamLineup;
  redLineup: ResolvedTeamLineup;
  benchSim: BenchFirstHalfSimResult | null;
  isInternational?: boolean;
  isEuropean?: boolean;
  europeanCompetitionId?: UefaCompetitionId;
  fixtureIdHint?: string;
  competitionId?: InternationalCompetitionId;
  competitionName?: string;
  stageLabel?: string;
}

export interface UnplayedMatchdayPayload {
  club: ClubMeta;
  opponent: ClubMeta;
  selection: CareerMatchdaySelection;
  isInternational?: boolean;
  isEuropean?: boolean;
  europeanCompetitionId?: UefaCompetitionId;
  fixtureIdHint?: string;
  competitionId?: InternationalCompetitionId;
  competitionName?: string;
  stageLabel?: string;
}

interface PlayerCareerPreMatchProps {
  save: PlayerCareerSave;
  club: ClubMeta;
  initialOpponent: ClubMeta;
  difficulty: DifficultyLevel;
  halfDurationSec: number;
  isInternationalMatch?: boolean;
  isEuropeanMatch?: boolean;
  europeanCompetitionId?: UefaCompetitionId;
  europeanCompetitionName?: string;
  europeanStageLabel?: string;
  europeanNeutralVenue?: string;
  fixtureIdHint?: string;
  internationalCompetitionId?: InternationalCompetitionId;
  internationalCompetitionName?: string;
  internationalStageLabel?: string;
  onChangeHalfDuration: (sec: number) => void;
  onBackToDashboard: () => void;
  onStartCareerMatch: (payload: CareerMatchLaunchPayload) => void;
  onSimulateUnplayedMatchday?: (payload: UnplayedMatchdayPayload) => void;
}

export const PlayerCareerPreMatch: React.FC<PlayerCareerPreMatchProps> = ({
  save,
  club,
  initialOpponent,
  difficulty,
  halfDurationSec,
  isInternationalMatch = false,
  isEuropeanMatch = false,
  europeanCompetitionId,
  europeanCompetitionName,
  europeanStageLabel,
  europeanNeutralVenue,
  fixtureIdHint,
  internationalCompetitionId,
  internationalCompetitionName,
  internationalStageLabel,
  onChangeHalfDuration,
  onBackToDashboard,
  onStartCareerMatch,
  onSimulateUnplayedMatchday,
}) => {
  const league = useMemo(() => getOfflineLeagueById(club.leagueId), [club.leagueId]);
  const euroMeta = europeanCompetitionId ? UEFA_COMPETITION_META[europeanCompetitionId] : null;
  const matchdayWeather = useMemo(
    () =>
      resolveCareerDayWeather(
        save.calendar?.currentWeekNumber ?? 1,
        save.calendar?.activeDayIndex ?? 0
      ),
    [save.calendar?.currentWeekNumber, save.calendar?.activeDayIndex]
  );
  const competitionTitle = isInternationalMatch
    ? internationalCompetitionName ?? 'International Fixture'
    : isEuropeanMatch
      ? europeanCompetitionName ?? euroMeta?.name ?? 'UEFA European Competition'
      : league.name;
  const activeStageLabel = isInternationalMatch
    ? internationalStageLabel
    : isEuropeanMatch
      ? europeanStageLabel
      : undefined;

  const opponent = initialOpponent;

  const [leagueSquads, setLeagueSquads] = useState<Record<string, PlayerRecord[]> | null>(null);
  const [loadingSquads, setLoadingSquads] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoadingSquads(true);
    if (isInternationalMatch) {
      Promise.all([
        loadNationalTeamSquadFromLocalDb(club.id),
        loadNationalTeamSquadFromLocalDb(opponent.id),
      ])
        .then(([blueSquad, redSquad]) => {
          if (!cancelled) {
            setLeagueSquads({
              [club.id]: blueSquad,
              [opponent.id]: redSquad,
            });
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingSquads(false);
        });
    } else {
      Promise.all([
        loadLeagueSquadsFromLocalDb(club.leagueId),
        opponent.leagueId !== club.leagueId || isEuropeanMatch
          ? loadClubSquad(opponent.id).catch(() => getOfflineSquadForClub(opponent.id))
          : Promise.resolve(null),
      ])
        .then(([data, externalOppSquad]) => {
          if (!cancelled) {
            const merged: Record<string, PlayerRecord[]> = { ...data };
            if (externalOppSquad && externalOppSquad.length > 0) {
              merged[opponent.id] = externalOppSquad;
            } else if (!merged[opponent.id] || merged[opponent.id].length === 0) {
              const offlineOpp = getOfflineSquadForClub(opponent.id);
              if (offlineOpp.length > 0) merged[opponent.id] = offlineOpp;
            }
            const overrides = save.worldNews?.squadOverrides;
            if (overrides && Object.keys(overrides.playerClubOverrides).length > 0) {
              for (const cid of [club.id, opponent.id]) {
                const worldSquad = getCareerWorldSquadForClub(cid, overrides);
                if (worldSquad.length > 0) {
                  merged[cid] = worldSquad;
                }
              }
            }
            setLeagueSquads(merged);
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingSquads(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [
    club.id,
    club.leagueId,
    isEuropeanMatch,
    isInternationalMatch,
    opponent.id,
    opponent.leagueId,
    save.worldNews?.squadOverrides,
  ]);

  // Small honest form adjustment from player's recent real career rating (0 on debut)
  const recentFormBonus = useMemo(() => {
    const avg = save.careerStats.averageRating;
    if (avg == null || save.careerStats.appearances === 0) return 0;
    if (avg >= 7.8) return 2;
    if (avg >= 7.1) return 1;
    if (avg <= 5.8) return -1;
    return 0;
  }, [save.careerStats.averageRating, save.careerStats.appearances]);

  const managerTrustVal = save.economy?.managerTrust ?? 52;
  const currentWeekNum = save.calendar?.currentWeekNumber ?? 1;
  const attendanceWarningLevel = save.development?.condition?.attendance?.warningLevel ?? 0;
  const consecutiveAbsences = save.development?.condition?.attendance?.consecutiveAbsences ?? 0;

  const physicalSummary = useMemo(
    () =>
      getPhysicalStatusSummary({
        fitness: save.development?.fitness ?? 100,
        fatigue: save.development?.fatigue ?? 0,
        condition: save.development?.condition,
      }),
    [save.development?.fitness, save.development?.fatigue, save.development?.condition]
  );

  const recentSelectionInputs = useMemo(
    () => getCareerRecentSelectionInputs(save),
    [save]
  );

  const selection: CareerMatchdaySelection | null = useMemo(() => {
    const baseClubSquad = leagueSquads?.[club.id];
    if (!baseClubSquad || baseClubSquad.length === 0) return null;
    const competitionImportance =
      opponent.ratings.overall >= club.ratings.overall + 4 ? 'high_stakes' : 'standard';
    return selectCareerMatchdaySquad(club, baseClubSquad, save.player, {
      careerPlayerFitness: save.development?.fitness ?? 100,
      careerPlayerFatigue: save.development?.fatigue ?? 0,
      matchSharpness: recentSelectionInputs.matchSharpness,
      recentMatchRatings: recentSelectionInputs.recentMatchRatings,
      recentTrainingQualityAvg: recentSelectionInputs.recentTrainingQualityAvg,
      activeInjury: recentSelectionInputs.activeInjury,
      returnToPlayManagedMatches: recentSelectionInputs.returnToPlayManagedMatches,
      recentFormBonus,
      managerTrust: managerTrustVal,
      weekNumber: currentWeekNum,
      competitionImportance,
      attendanceWarningLevel,
      consecutiveAbsences,
      difficulty: save.difficulty,
    });
  }, [
    leagueSquads,
    club,
    opponent.ratings.overall,
    save.player,
    save.difficulty,
    save.development?.fitness,
    save.development?.fatigue,
    recentSelectionInputs,
    recentFormBonus,
    managerTrustVal,
    currentWeekNum,
    attendanceWarningLevel,
    consecutiveAbsences,
  ]);

  const redLineup: ResolvedTeamLineup | null = useMemo(() => {
    const oppSquad = leagueSquads?.[opponent.id];
    if (!oppSquad || oppSquad.length === 0) return null;
    return resolveTeamLineup(opponent, oppSquad);
  }, [leagueSquads, opponent]);

  const pos = save.player.primaryPosition as CareerPositionCode;
  const isBench = selection?.careerPlayerStatus === 'bench';
  const isUnplayed =
    selection?.careerPlayerStatus === 'unused_sub' ||
    selection?.careerPlayerStatus === 'not_selected';
  const objectives = useMemo(
    () => generatePositionObjectives(pos, Boolean(isBench)),
    [pos, isBench]
  );

  const clubVisual = useMemo(
    () => clubToVisualMeta(realClubToClubDefinition(club), 'home'),
    [club]
  );
  const oppVisual = useMemo(
    () => clubToVisualMeta(realClubToClubDefinition(opponent), 'home'),
    [opponent]
  );

  const handleLaunchMatch = () => {
    if (!selection || !redLineup) return;
    const sharedCompetitionMeta = {
      isInternational: isInternationalMatch,
      isEuropean: isEuropeanMatch || undefined,
      europeanCompetitionId: isEuropeanMatch ? europeanCompetitionId : undefined,
      fixtureIdHint,
      competitionId: internationalCompetitionId,
      competitionName: isInternationalMatch
        ? internationalCompetitionName
        : isEuropeanMatch
          ? competitionTitle
          : undefined,
      stageLabel: activeStageLabel,
    };
    if (
      selection.isInjuredOut ||
      selection.careerPlayerStatus === 'unused_sub' ||
      selection.careerPlayerStatus === 'not_selected'
    ) {
      onSimulateUnplayedMatchday?.({
        club,
        opponent,
        selection,
        ...sharedCompetitionMeta,
      });
      return;
    }
    if (selection.careerPlayerStatus === 'bench') {
      const benchSim = simulateBenchSpellUntilSub(club, opponent, selection.plannedSubMinute);
      const liveBlueLineup = applyCareerSubstitutionToLineup(selection, save.player);
      onStartCareerMatch({
        club,
        opponent,
        selection,
        liveBlueLineup,
        redLineup,
        benchSim,
        ...sharedCompetitionMeta,
      });
      return;
    }

    onStartCareerMatch({
      club,
      opponent,
      selection,
      liveBlueLineup: selection.lineup,
      redLineup,
      benchSim: null,
      ...sharedCompetitionMeta,
    });
  };

  const bannerGradient = isEuropeanMatch && euroMeta
    ? `linear-gradient(180deg, ${euroMeta.accentColor} 0%, ${euroMeta.primaryColor} 100%)`
    : 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)';

  return (
    <div
      data-testid="player-career-prematch"
      className="absolute inset-0 z-30 flex flex-col overflow-hidden"
    >
      <StadiumMenuBackdrop />

      <div className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-4 px-3 py-3 sm:px-6 sm:py-5 pb-10">
          {/* Header */}
          <header className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              data-testid="pc-prematch-back-btn"
              onClick={onBackToDashboard}
              className="flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[#3b5272] bg-gradient-to-b from-[#25354c] to-[#131e2e] px-3.5 py-2 font-display text-base sm:text-lg font-extrabold tracking-wider text-white shadow-[0_4px_0_#09101a] hover:brightness-110 cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5 text-sky-300 shrink-0" />
              <span>CAREER HUB</span>
            </button>

            <div className="flex flex-col items-end text-right leading-none">
              <span className="font-display text-xs font-extrabold uppercase tracking-[0.14em] text-[#facc15]">
                {competitionTitle} ·{' '}
                {isInternationalMatch
                  ? 'INTERNATIONAL SQUAD'
                  : isEuropeanMatch
                    ? 'EUROPEAN NIGHT'
                    : 'MATCHDAY SQUAD'}
              </span>
              <h1
                className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-white"
                style={{ textShadow: '0 3px 0 #0b1629' }}
              >
                {isInternationalMatch
                  ? 'INTERNATIONAL LINEUP'
                  : isEuropeanMatch
                    ? `${euroMeta?.shortName ?? 'UEFA'} MATCHDAY`
                    : 'PRE-MATCH LINEUP'}
              </h1>
            </div>
          </header>

          {/* Matchup Banner + Opponent Selector */}
          <section className="overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34]/96 shadow-[0_18px_44px_rgba(4,12,28,0.68)] ring-2 ring-[#2563eb]/50">
            <div
              className="px-4 py-2.5 sm:px-5 flex flex-wrap items-center justify-between gap-2"
              style={{
                background: bannerGradient,
                borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
              }}
            >
              <span className="font-display text-lg sm:text-xl font-extrabold tracking-wider text-white">
                {europeanNeutralVenue ?? club.stadium} · {competitionTitle}
                {activeStageLabel ? ` (${activeStageLabel})` : ''}
              </span>
              <span className="text-xs font-extrabold uppercase tracking-wider text-sky-100">
                Player-Locked Control: {save.player.shortName} ({pos})
              </span>
            </div>

            <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 items-center gap-4">
              {/* Your Club / National Team */}
              <div className="flex items-center justify-center md:justify-start gap-3">
                <TeamCrest team="blue" visual={clubVisual} size={56} className="shrink-0" />
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                    {isInternationalMatch ? 'National Team' : 'Your Club'} · {club.defaultFormation}
                  </span>
                  <h2 className="truncate font-display text-2xl font-extrabold text-white leading-tight">
                    {club.name}
                  </h2>
                  <p className="text-xs font-bold text-slate-300 tabular-nums">
                    OVR {club.ratings.overall} · ATT {club.ratings.attack} · MID {club.ratings.midfield} · DEF {club.ratings.defence}
                  </p>
                </div>
              </div>

              {/* Center VS */}
              <div className="flex flex-col items-center justify-center gap-1">
                <span className="font-display text-3xl font-extrabold tracking-widest text-amber-300">
                  VS
                </span>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                  Scheduled Fixture
                </span>
              </div>

              {/* Opponent Club */}
              <div className="flex items-center justify-center md:justify-end gap-3">
                <div className="min-w-0 text-right">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-300">
                    Opponent · {opponent.defaultFormation}
                  </span>
                  <h2
                    data-testid="pc-prematch-opponent-name"
                    className="truncate font-display text-2xl font-extrabold text-white leading-tight"
                  >
                    {opponent.name}
                  </h2>
                  <p className="text-xs font-bold text-slate-300 tabular-nums">
                    OVR {opponent.ratings.overall} · ATT {opponent.ratings.attack} · MID {opponent.ratings.midfield} · DEF {opponent.ratings.defence}
                  </p>
                </div>
                <TeamCrest team="red" visual={oppVisual} size={56} className="shrink-0" />
              </div>
            </div>
          </section>

          {/* Manager Selection Decision Banner */}
          {selection && (
            <section
              data-testid="pc-prematch-selection-status"
              className={`rounded-2xl border-2 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                selection.careerPlayerStatus === 'starter'
                  ? 'border-emerald-400/55 bg-emerald-500/14'
                  : selection.careerPlayerStatus === 'bench'
                    ? 'border-amber-400/55 bg-amber-500/14'
                    : selection.careerPlayerStatus === 'unused_sub'
                      ? 'border-sky-400/45 bg-sky-500/12'
                      : 'border-rose-400/50 bg-rose-500/14'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                    selection.careerPlayerStatus === 'starter'
                      ? 'border-emerald-300/60 bg-emerald-500/25 text-emerald-200'
                      : selection.careerPlayerStatus === 'bench'
                        ? 'border-amber-300/60 bg-amber-500/25 text-amber-200'
                        : selection.careerPlayerStatus === 'unused_sub'
                          ? 'border-sky-300/60 bg-sky-500/25 text-sky-200'
                          : 'border-rose-300/60 bg-rose-500/25 text-rose-200'
                  }`}
                >
                  {selection.careerPlayerStatus === 'starter' ? (
                    <UserCheck className="h-6 w-6" />
                  ) : (
                    <Clock className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      data-testid="pc-prematch-role-pill"
                      className={`rounded-md px-2 py-0.5 font-display text-sm font-extrabold uppercase tracking-wider ${
                        selection.careerPlayerStatus === 'starter'
                          ? 'bg-emerald-400 text-slate-950'
                          : selection.careerPlayerStatus === 'bench'
                            ? 'bg-amber-400 text-slate-950'
                            : selection.careerPlayerStatus === 'unused_sub'
                              ? 'bg-sky-300 text-slate-950'
                              : 'bg-rose-400 text-slate-950'
                      }`}
                    >
                      {selection.isInjuredOut
                        ? `UNAVAILABLE · INJURED`
                        : selection.careerPlayerStatus === 'starter'
                          ? `STARTING XI · ${selection.assignedSlotLabel}`
                          : selection.careerPlayerStatus === 'bench'
                            ? `ON THE BENCH · SUB AROUND ${selection.plannedSubMinute}'`
                            : selection.careerPlayerStatus === 'unused_sub'
                              ? `UNUSED SUBSTITUTE · 0 MIN`
                              : `NOT SELECTED IN SQUAD`}
                    </span>
                    <span className="text-xs font-extrabold text-white">
                      {save.player.fullName} ({save.player.overall} OVR · POT {save.development?.potential ?? save.player.overall})
                    </span>
                    <span
                      data-testid="pc-prematch-trust-pill"
                      className="rounded-md border border-white/20 bg-[#091529]/85 px-2 py-0.5 font-clock text-xs font-black text-amber-200 tabular-nums"
                    >
                      TRUST {selection.managerTrust}% ({getManagerTrustTier(selection.managerTrust)})
                    </span>
                    <span
                      data-testid="pc-prematch-fitness-pill"
                      className="rounded-md border border-white/20 bg-[#091529]/85 px-2 py-0.5 font-clock text-xs font-black text-sky-200 tabular-nums"
                    >
                      FIT {save.development?.fitness ?? 100}% · FAT {save.development?.fatigue ?? 0}% · SHP {selection.matchSharpness ?? physicalSummary.matchSharpness}%
                    </span>
                    {selection.recentFormAvg != null && (
                      <span
                        data-testid="pc-prematch-form-pill"
                        className="rounded-md border border-white/20 bg-[#091529]/85 px-2 py-0.5 font-clock text-xs font-black text-emerald-200 tabular-nums"
                      >
                        FORM {selection.recentFormAvg.toFixed(1)}
                      </span>
                    )}
                    {selection.isManagedReturn && (
                      <span
                        data-testid="pc-prematch-managed-return"
                        className="rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 font-clock text-xs font-black text-amber-200 uppercase"
                      >
                        MANAGED RETURN · {selection.managedMinutesCap ?? 65}&apos; CAP
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs sm:text-sm font-semibold text-slate-100 leading-snug">
                    {selection.managerNote}
                  </p>
                  {selection.selectionReason && selection.selectionReason !== selection.managerNote && (
                    <p className="mt-0.5 text-xs font-medium text-slate-300">
                      Selection Verdict: {selection.selectionReason}
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Main Grid: Starting XI & Bench + Objectives & Settings */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* LEFT: Manager's Matchday Squad (7 cols) */}
            <section className="lg:col-span-7 overflow-hidden rounded-2xl border-2 border-white/20 bg-[#0b182e]/95 shadow-[0_14px_34px_rgba(4,12,28,0.6)]">
              <div className="border-b border-white/12 bg-[#102342] px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-sky-300" />
                  <h2 className="font-display text-xl font-extrabold tracking-wider text-white">
                    {club.shortName.toUpperCase()} MATCHDAY SQUAD
                  </h2>
                </div>
                <span className="text-xs font-bold text-slate-300">
                  Formation {club.defaultFormation}
                </span>
              </div>

              <div className="p-4 space-y-4">
                {loadingSquads || !selection ? (
                  <p className="py-8 text-center text-sm font-semibold text-slate-300">
                    Selecting matchday squad from {club.name}&apos;s roster...
                  </p>
                ) : (
                  <>
                    {/* Starting XI */}
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-sky-300 mb-2">
                        Starting XI (11)
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {selection.lineup.starters.map((entry) => {
                          const isUser = entry.player.id === save.player.id;
                          return (
                            <div
                              key={`${entry.slot.slotIndex}-${entry.player.id}`}
                              data-testid={isUser ? 'pc-prematch-user-row' : undefined}
                              className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs ${
                                isUser
                                  ? 'border-emerald-300 bg-emerald-500/20 ring-1 ring-emerald-300/60'
                                  : 'border-white/10 bg-[#091529]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-10 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-extrabold ${
                                    isUser
                                      ? 'bg-emerald-400 text-slate-950'
                                      : 'bg-white/10 text-sky-200'
                                  }`}
                                >
                                  {entry.slot.label}
                                </span>
                                <span className="truncate font-bold text-white">
                                  {entry.player.shortName}
                                </span>
                                {isUser && (
                                  <span className="shrink-0 rounded bg-emerald-400/25 border border-emerald-300/50 px-1.5 py-0.5 text-[9px] font-black uppercase text-emerald-100">
                                    YOU
                                  </span>
                                )}
                              </div>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 font-clock text-xs font-black tabular-nums ${getRatingColorClass(
                                  entry.player.overall
                                )}`}
                              >
                                {entry.player.overall}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Substitutes Bench */}
                    <div className="border-t border-white/10 pt-3">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-300 mb-2">
                        Substitutes Bench ({selection.lineup.bench.slice(0, 7).length})
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {selection.lineup.bench.slice(0, 7).map((sub) => {
                          const isUser = sub.id === save.player.id;
                          return (
                            <div
                              key={sub.id}
                              data-testid={isUser ? 'pc-prematch-user-row' : undefined}
                              className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs ${
                                isUser
                                  ? 'border-amber-300 bg-amber-500/20 ring-1 ring-amber-300/60'
                                  : 'border-white/8 bg-[#091529]/80'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-10 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-extrabold ${
                                    isUser
                                      ? 'bg-amber-400 text-slate-950'
                                      : 'bg-white/8 text-slate-300'
                                  }`}
                                >
                                  {sub.primaryPosition}
                                </span>
                                <span className="truncate font-bold text-white">
                                  {sub.shortName}
                                </span>
                                {isUser && (
                                  <span className="shrink-0 rounded bg-amber-400/25 border border-amber-300/50 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-100">
                                    YOU
                                  </span>
                                )}
                              </div>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 font-clock text-xs font-black tabular-nums ${getRatingColorClass(
                                  sub.overall
                                )}`}
                              >
                                {sub.overall}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      {selection.careerPlayerStatus === 'not_selected' && (
                        <div className="mt-2.5 rounded-xl border border-rose-400/35 bg-rose-500/12 px-3 py-2 text-xs font-semibold text-rose-100">
                          Not in 18-man squad: {save.player.fullName} ({save.player.overall} OVR) —{' '}
                          {selection.selectionReason ?? 'Build fitness and Manager Trust through training.'}
                        </div>
                      )}
                      <div
                        data-testid="pc-prematch-condition-summary"
                        className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-[#081529] px-3 py-2 text-xs"
                      >
                        <span className="font-bold text-sky-200">
                          Physical Status: <strong className="text-white">{physicalSummary.status}</strong> · Sharpness{' '}
                          <strong className="text-emerald-200">{physicalSummary.matchSharpness}%</strong>
                        </span>
                        <span className="font-semibold text-slate-300 tabular-nums">
                          Kickoff Stamina {physicalSummary.expectedKickoffStamina}% · Max Ceiling{' '}
                          {physicalSummary.maxMatchStaminaCeiling}%
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* RIGHT: Position Objectives + Match Settings + Kick Off (5 cols) */}
            <div className="lg:col-span-5 space-y-4">
              {/* Match Objectives */}
              <section
                data-testid="pc-prematch-objectives"
                className="overflow-hidden rounded-2xl border-2 border-white/20 bg-[#0b182e]/95 shadow-[0_14px_34px_rgba(4,12,28,0.6)]"
              >
                <div className="border-b border-white/12 bg-[#102342] px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Target className="h-4 w-4 text-emerald-300" />
                    <h2 className="font-display text-xl font-extrabold tracking-wider text-white">
                      MATCH OBJECTIVES ({pos})
                    </h2>
                  </div>
                  <span className="text-[11px] font-bold uppercase text-slate-400">
                    Optional
                  </span>
                </div>

                <div className="p-4 space-y-2.5">
                  {objectives.map((obj) => (
                    <div
                      key={obj.id}
                      className="rounded-xl border border-white/10 bg-[#091529] px-3 py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-extrabold text-white">
                          {obj.title}
                        </span>
                        <span className="rounded bg-sky-500/20 border border-sky-400/35 px-2 py-0.5 font-clock text-xs font-black text-sky-200 tabular-nums">
                          {obj.target}
                          {obj.unit ?? ''}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] font-semibold text-slate-400">
                        {obj.description}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Match Options & Kick Off */}
              <section className="rounded-2xl border-2 border-white/20 bg-[#0b182e]/95 p-4 space-y-3.5 shadow-[0_14px_34px_rgba(4,12,28,0.6)]">
                <div
                  data-testid="pc-prematch-career-difficulty"
                  className="flex items-center justify-between rounded-xl border border-white/12 bg-[#091529] px-3 py-2 text-xs"
                >
                  <span className="font-extrabold uppercase tracking-wider text-slate-400">
                    Career Difficulty
                  </span>
                  <span className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 font-extrabold uppercase tracking-wider text-sky-200">
                    {getDifficultyDisplayLabel(normalizeCareerDifficulty(difficulty))}
                  </span>
                </div>

                <div
                  data-testid="pc-prematch-weather"
                  className="flex items-center justify-between rounded-xl border border-white/12 bg-[#091529] px-3 py-2 text-xs"
                >
                  <span className="font-extrabold uppercase tracking-wider text-slate-400">
                    Matchday Weather
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 font-extrabold uppercase tracking-wider ${
                      matchdayWeather.condition === 'snowy'
                        ? 'border-cyan-300/40 bg-cyan-500/15 text-cyan-100'
                        : matchdayWeather.condition === 'rainy'
                          ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                          : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    {matchdayWeather.condition === 'snowy' ? (
                      <CloudSnow className="h-3.5 w-3.5 text-cyan-200" />
                    ) : matchdayWeather.condition === 'rainy' ? (
                      <CloudRain className="h-3.5 w-3.5 text-sky-300" />
                    ) : (
                      <Sun className="h-3.5 w-3.5 text-amber-300" />
                    )}
                    <span>
                      {matchdayWeather.seasonLabel} · {matchdayWeather.monthShort} ·{' '}
                      {matchdayWeather.condition} · {matchdayWeather.temperatureC}°C
                    </span>
                  </span>
                </div>

                <div>
                  <span className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-300 mb-1.5">
                    Match Length
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {DURATION_OPTIONS.map((opt) => (
                      <button
                        key={opt.halfSec}
                        type="button"
                        onClick={() => onChangeHalfDuration(opt.halfSec)}
                        className={`min-h-[40px] rounded-xl border px-2 py-1.5 text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
                          halfDurationSec === opt.halfSec
                            ? 'border-sky-300 bg-sky-500/25 text-white'
                            : 'border-white/14 bg-[#091529] text-slate-300 hover:border-white/30'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#091529]/85 px-3 py-2 text-[11px] font-semibold text-slate-300 flex items-start gap-2">
                  <Shield className="h-4 w-4 text-sky-300 shrink-0 mt-0.5" />
                  <span>
                    Off-ball: tap <strong className="text-white">Pass</strong> to call for a pass or{' '}
                    <strong className="text-white">Through</strong> to call for a run into space.
                  </span>
                </div>

                {selection?.isInjuredOut || isUnplayed ? (
                  <button
                    type="button"
                    data-testid="pc-prematch-sim-btn"
                    disabled={!selection || !redLineup}
                    onClick={handleLaunchMatch}
                    className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl border-2 border-sky-400/60 bg-gradient-to-b from-[#2563eb] to-[#1d4ed8] px-5 py-3 font-display text-xl sm:text-[24px] font-extrabold tracking-wider text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.45),0_4px_0_#1e3a8a,0_8px_18px_rgba(0,0,0,0.35)] hover:brightness-110 active:translate-y-0.5 transition-transform disabled:opacity-50 cursor-pointer"
                  >
                    <Clock className="h-6 w-6 shrink-0" />
                    <span>
                      {selection?.isInjuredOut
                        ? 'SIMULATE MATCHDAY (REHAB)'
                        : 'SIMULATE MATCHDAY (0 MIN)'}
                    </span>
                  </button>
                ) : isBench && selection ? (
                  <button
                    type="button"
                    data-testid="pc-prematch-kickoff-btn"
                    disabled={!selection || !redLineup}
                    onClick={handleLaunchMatch}
                    className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-5 py-3 font-display text-xl sm:text-[24px] font-extrabold tracking-wider text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.55),0_4px_0_#0b4512,0_8px_18px_rgba(0,0,0,0.35)] hover:brightness-105 active:translate-y-0.5 transition-transform disabled:opacity-50 cursor-pointer"
                    style={{ textShadow: '0 2px 0 #0a4410' }}
                  >
                    <Play className="h-6 w-6 fill-white shrink-0" />
                    <span>ENTER AS SUB (~{selection.plannedSubMinute}&apos;)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="pc-prematch-kickoff-btn"
                    disabled={!selection || !redLineup}
                    onClick={handleLaunchMatch}
                    className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-5 py-3 font-display text-2xl sm:text-[28px] font-extrabold tracking-wider text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.55),0_4px_0_#0b4512,0_8px_18px_rgba(0,0,0,0.35)] hover:brightness-105 active:translate-y-0.5 transition-transform disabled:opacity-50 cursor-pointer"
                    style={{ textShadow: '0 2px 0 #0a4410' }}
                  >
                    <Play className="h-6 w-6 fill-white shrink-0" />
                    <span>KICK OFF</span>
                  </button>
                )}
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

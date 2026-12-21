import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  Globe,
  Info,
  Shield,
  Trophy,
  XCircle,
} from 'lucide-react';
import { findOfflineClubById } from '../../data/football/offlineDb';
import type { PlayerCareerSave } from '../../game/playerCareer';
import {
  createInitialInternationalWorldState,
  evaluateChanPlayerEligibility,
  isTeamParticipatingInCompetition,
  NATIONAL_TEAMS,
  OFFICIAL_INTERNATIONAL_COMPETITION_CATALOG,
  type ConfederationId,
  type InternationalCompetitionInstance,
  type InternationalStandingRow,
  type TeamQualificationStatus,
} from '../../game/playerCareerInternational';

interface PlayerCareerInternationalHubProps {
  save: PlayerCareerSave;
}

type ConfedFilterId = 'ALL' | 'FIFA' | ConfederationId;

const CONFED_FILTERS: readonly { id: ConfedFilterId; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'FIFA', label: 'FIFA' },
  { id: 'UEFA', label: 'UEFA' },
  { id: 'CAF', label: 'CAF' },
  { id: 'CONMEBOL', label: 'CONMEBOL' },
  { id: 'CONCACAF', label: 'CONCACAF' },
  { id: 'AFC', label: 'AFC' },
  { id: 'OFC', label: 'OFC' },
];

function getPhaseBadgeStyle(phase: InternationalCompetitionInstance['phase']): {
  label: string;
  classes: string;
} {
  switch (phase) {
    case 'completed':
      return {
        label: 'Completed',
        classes: 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200',
      };
    case 'knockout':
      return {
        label: 'Knockout Stage',
        classes: 'border-amber-400/45 bg-amber-500/20 text-amber-200',
      };
    case 'playoffs':
      return {
        label: 'Play-offs',
        classes: 'border-orange-400/45 bg-orange-500/20 text-orange-200',
      };
    case 'group_stage':
      return {
        label: 'Group Stage',
        classes: 'border-sky-400/45 bg-sky-500/20 text-sky-200',
      };
    case 'qualifying':
      return {
        label: 'Qualifying',
        classes: 'border-indigo-400/45 bg-indigo-500/20 text-indigo-200',
      };
    case 'upcoming':
    default:
      return {
        label: 'Upcoming',
        classes: 'border-white/20 bg-white/10 text-slate-300',
      };
  }
}

function getStandingStatusBadge(status: TeamQualificationStatus): {
  short: string;
  classes: string;
} | null {
  switch (status) {
    case 'champion':
      return {
        short: 'CHAMP',
        classes: 'bg-amber-400/25 text-amber-200 border border-amber-400/50',
      };
    case 'qualified':
      return {
        short: 'QUAL',
        classes: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40',
      };
    case 'promoted':
      return {
        short: 'PROM',
        classes: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40',
      };
    case 'playoff':
      return {
        short: 'P/O',
        classes: 'bg-amber-500/20 text-amber-200 border border-amber-400/40',
      };
    case 'relegated':
      return {
        short: 'REL',
        classes: 'bg-rose-500/20 text-rose-200 border border-rose-400/40',
      };
    case 'eliminated':
      return {
        short: 'OUT',
        classes: 'bg-slate-600/35 text-slate-300 border border-white/10',
      };
    case 'in_progress':
    default:
      return null;
  }
}

function getCatalogStatusMeta(
  status: (typeof OFFICIAL_INTERNATIONAL_COMPETITION_CATALOG)[number]['status']
): { label: string; classes: string } {
  switch (status) {
    case 'active':
      return {
        label: 'Active',
        classes: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
      };
    case 'seasonal_cycle':
      return {
        label: 'Multi-Year Cycle',
        classes: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
      };
    case 'discontinued':
      return {
        label: 'Discontinued',
        classes: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
      };
    case 'not_established':
      return {
        label: 'Not Established',
        classes: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
      };
    case 'limited_squad_data':
    default:
      return {
        label: 'Limited Club DB Data',
        classes: 'border-slate-400/40 bg-slate-500/20 text-slate-200',
      };
  }
}

function findPlayerStandingRow(
  comp: InternationalCompetitionInstance,
  teamId: string | null
): { groupName: string; row: InternationalStandingRow; position: number } | null {
  if (!teamId) return null;
  for (const group of comp.groups) {
    const idx = group.standings.findIndex((row) => row.teamId === teamId);
    if (idx >= 0) {
      return { groupName: group.name, row: group.standings[idx], position: idx + 1 };
    }
  }
  return null;
}

export const PlayerCareerInternationalHub: React.FC<PlayerCareerInternationalHubProps> = ({
  save,
}) => {
  const intl = save.international;
  const world = useMemo(
    () =>
      intl?.world ??
      createInitialInternationalWorldState({
        seasonLabel: save.seasonLabel,
        allTeams: NATIONAL_TEAMS,
      }),
    [intl?.world, save.seasonLabel]
  );

  const playerTeamId = intl?.nationalTeamId ?? null;
  const playerTeamName = intl?.nationalTeamName ?? save.player.nationality;
  const playerConfed = intl?.confederation ?? null;

  const [confedFilter, setConfedFilter] = useState<ConfedFilterId>('ALL');
  const [selectedCompId, setSelectedCompId] = useState<string>('');
  const [showFixturesGroupId, setShowFixturesGroupId] = useState<string | null>(null);
  const [showGovernance, setShowGovernance] = useState(false);

  const currentClub = useMemo(
    () => (save.clubId ? findOfflineClubById(save.clubId) : null),
    [save.clubId]
  );

  const chanEligibility = useMemo(
    () => evaluateChanPlayerEligibility(save.player, currentClub, playerConfed),
    [save.player, currentClub, playerConfed]
  );

  const filteredCompetitions = useMemo(() => {
    if (confedFilter === 'ALL') return world.competitions;
    return world.competitions.filter((c) => c.confederation === confedFilter);
  }, [world.competitions, confedFilter]);

  useEffect(() => {
    if (filteredCompetitions.length === 0) {
      setSelectedCompId('');
      return;
    }
    const stillExists = filteredCompetitions.some((c) => c.id === selectedCompId);
    if (stillExists) return;

    const involvingPlayer = playerTeamId
      ? filteredCompetitions.find((c) => isTeamParticipatingInCompetition(c, playerTeamId))
      : undefined;
    setSelectedCompId((involvingPlayer ?? filteredCompetitions[0]).id);
    setShowFixturesGroupId(null);
  }, [filteredCompetitions, selectedCompId, playerTeamId]);

  const selectedComp = useMemo(
    () => filteredCompetitions.find((c) => c.id === selectedCompId) ?? filteredCompetitions[0] ?? null,
    [filteredCompetitions, selectedCompId]
  );

  const playerStanding = useMemo(
    () => (selectedComp ? findPlayerStandingRow(selectedComp, playerTeamId) : null),
    [selectedComp, playerTeamId]
  );

  const playerParticipates = useMemo(
    () =>
      selectedComp && playerTeamId
        ? isTeamParticipatingInCompetition(selectedComp, playerTeamId)
        : false,
    [selectedComp, playerTeamId]
  );

  const playerMissedQualification = Boolean(
    selectedComp &&
      playerTeamId &&
      selectedComp.isFinalTournament &&
      selectedComp.requiresQualification &&
      !playerParticipates &&
      (selectedComp.confederation === 'FIFA' || selectedComp.confederation === playerConfed)
  );

  const knockoutRounds = useMemo(() => {
    if (!selectedComp || selectedComp.knockoutMatches.length === 0) return [];
    const order: Array<'Play-off' | 'Quarter-Final' | 'Semi-Final' | 'Final'> = [
      'Play-off',
      'Quarter-Final',
      'Semi-Final',
      'Final',
    ];
    return order
      .map((round) => ({
        round,
        matches: selectedComp.knockoutMatches.filter((m) => m.round === round),
      }))
      .filter((entry) => entry.matches.length > 0);
  }, [selectedComp]);

  return (
    <div
      data-testid="pc-intl-competitions-hub"
      className="border-t border-white/15 bg-[#091529]/90 p-4 space-y-4"
    >
      {/* Hub Header + Cycle Info */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-sky-300 shrink-0" />
            <h3 className="font-display text-lg font-extrabold tracking-wider text-white uppercase">
              GLOBAL INTERNATIONAL COMPETITIONS &amp; QUALIFIERS
            </h3>
          </div>
          <p className="mt-0.5 text-xs font-medium text-slate-300">
            Season {world.seasonLabel} · 4-Year FIFA Cycle Year {(world.cycleSeasonIndex % 4) + 1} of 4 ·{' '}
            Simulated through Week {world.simulatedThroughWeek}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {playerConfed && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-extrabold text-sky-200">
              <Flag className="h-3 w-3" />
              <span>
                {playerTeamName} · {playerConfed}
              </span>
            </span>
          )}
          {playerConfed === 'CAF' && (
            <span
              data-testid="pc-intl-chan-badge"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold ${
                chanEligibility.eligible
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
              }`}
              title={chanEligibility.reason}
            >
              <span>{chanEligibility.eligible ? 'CHAN Eligible' : 'CHAN: Abroad'}</span>
            </span>
          )}
        </div>
      </div>

      {/* Confederation Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter international competitions by confederation"
        className="flex flex-wrap items-center gap-1.5"
      >
        {CONFED_FILTERS.map((f) => {
          const active = confedFilter === f.id;
          const count =
            f.id === 'ALL'
              ? world.competitions.length
              : world.competitions.filter((c) => c.confederation === f.id).length;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`pc-intl-confed-tab-${f.id.toLowerCase()}`}
              onClick={() => setConfedFilter(f.id)}
              className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-sky-400 text-[#071525] shadow-sm'
                  : 'border border-white/15 bg-[#0d1c34] text-slate-200 hover:bg-white/12'
              }`}
            >
              <span>{f.label}</span>
              <span
                className={`ml-1.5 font-clock text-[10px] tabular-nums ${
                  active ? 'text-[#071525]/80' : 'text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Competition Selector Grid */}
      {filteredCompetitions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#0d1c34]/70 p-4 text-center text-xs font-semibold text-slate-300">
          No active {confedFilter} tournament scheduled in this season of the 4-year international cycle. Check the governance schedule below for upcoming editions.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {filteredCompetitions.map((comp) => {
            const active = selectedComp?.id === comp.id;
            const phaseMeta = getPhaseBadgeStyle(comp.phase);
            const hasPlayerTeam = playerTeamId
              ? isTeamParticipatingInCompetition(comp, playerTeamId)
              : false;
            return (
              <button
                key={comp.id}
                type="button"
                data-testid={`pc-intl-comp-btn-${comp.id}`}
                onClick={() => {
                  setSelectedCompId(comp.id);
                  setShowFixturesGroupId(null);
                }}
                className={`flex flex-col justify-between gap-1.5 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-sky-400 bg-sky-500/15 shadow-[0_0_16px_rgba(56,189,248,0.18)]'
                    : 'border-white/12 bg-[#0d1c34]/90 hover:border-white/30 hover:bg-[#112442]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-clock text-[10px] font-black uppercase tracking-wider text-sky-200">
                    {comp.confederation}
                  </span>
                  <span
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${phaseMeta.classes}`}
                  >
                    {phaseMeta.label}
                  </span>
                </div>

                <div>
                  <div className="font-display text-base font-extrabold tracking-wide text-white leading-tight">
                    {comp.name}
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-slate-300">
                    {comp.isFinalTournament ? 'Final Tournament' : 'Qualification / League'} ·{' '}
                    {comp.groups.length > 0
                      ? `${comp.groups.length} ${comp.groups.length === 1 ? 'Table' : 'Groups'}`
                      : 'Knockout'}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-1.5 text-[10px] font-bold">
                  {comp.championTeamName ? (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Trophy className="h-3 w-3 shrink-0" />
                      <span>Winner: {comp.championTeamName}</span>
                    </span>
                  ) : hasPlayerTeam ? (
                    <span className="text-emerald-300">Your nation participating</span>
                  ) : (
                    <span className="text-slate-400">
                      Windows: Wk {comp.activeWindowWeeks.join(', ')}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Competition Full Details: Status, Groups, Standings & Knockouts */}
      {selectedComp && (
        <div
          data-testid="pc-intl-comp-detail"
          className="rounded-2xl border border-white/18 bg-[#0b182e] p-4 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/12 pb-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 font-clock text-[10px] font-black uppercase text-sky-200">
                  {selectedComp.confederation}
                </span>
                <h4 className="font-display text-xl font-extrabold tracking-wide text-white leading-tight">
                  {selectedComp.name}
                </h4>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                    getPhaseBadgeStyle(selectedComp.phase).classes
                  }`}
                >
                  {getPhaseBadgeStyle(selectedComp.phase).label}
                </span>
              </div>
              <p className="text-xs font-medium text-slate-300">{selectedComp.formatNote}</p>
              {selectedComp.dataCoverageNote && (
                <p className="text-[11px] font-semibold text-amber-200/90 flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>{selectedComp.dataCoverageNote}</span>
                </p>
              )}
            </div>

            {selectedComp.championTeamName && (
              <div
                data-testid="pc-intl-comp-champion"
                className="flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2"
              >
                <Trophy className="h-5 w-5 text-amber-300 shrink-0" />
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                    Tournament Champion
                  </div>
                  <div className="font-display text-base font-extrabold text-white">
                    {selectedComp.championTeamName}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Player Nation Status Banner */}
          {playerTeamId && (playerParticipates || playerMissedQualification || selectedComp.kind === 'chan') && (
            <div
              data-testid="pc-intl-player-nation-status"
              className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                playerMissedQualification
                  ? 'border-rose-400/45 bg-rose-500/12 text-rose-100'
                  : playerParticipates
                    ? 'border-sky-400/45 bg-sky-500/12 text-sky-100'
                    : 'border-amber-400/40 bg-amber-500/12 text-amber-100'
              }`}
            >
              <div className="flex items-center gap-2">
                {playerMissedQualification ? (
                  <XCircle className="h-4 w-4 text-rose-300 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-sky-300 shrink-0" />
                )}
                <div>
                  {playerMissedQualification ? (
                    <span className="font-bold">
                      {playerTeamName} did not qualify for {selectedComp.name}. Only nations that earned qualification via qualifiers enter this final tournament.
                    </span>
                  ) : playerStanding ? (
                    <span className="font-bold">
                      {playerTeamName} · {playerStanding.groupName} · Rank #{playerStanding.position} ({playerStanding.row.pts} pts, {playerStanding.row.won}W-{playerStanding.row.drawn}D-{playerStanding.row.lost}L)
                    </span>
                  ) : selectedComp.kind === 'chan' ? (
                    <span className="font-bold">{chanEligibility.reason}</span>
                  ) : (
                    <span className="font-bold">
                      {playerTeamName} is competing in {selectedComp.name}.
                    </span>
                  )}
                </div>
              </div>

              {selectedComp.kind === 'chan' && (
                <span className="rounded-md bg-black/30 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                  {chanEligibility.eligible ? 'Domestic League Eligible' : 'Ineligible (Playing Abroad)'}
                </span>
              )}
            </div>
          )}

          {/* Group Standings Tables */}
          {selectedComp.groups.length > 0 && (
            <div
              className={`grid grid-cols-1 ${
                selectedComp.groups.length > 1 ? 'xl:grid-cols-2' : ''
              } gap-3`}
            >
              {selectedComp.groups.map((group) => {
                const isFixturesOpen = showFixturesGroupId === group.groupId;
                return (
                  <div
                    key={group.groupId}
                    data-testid={`pc-intl-group-${group.groupId}`}
                    className="overflow-hidden rounded-xl border border-white/14 bg-[#091529]"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#102240] px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-extrabold tracking-wider text-white uppercase">
                          {group.name}
                        </span>
                        {group.tier && (
                          <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-clock text-[10px] font-black text-sky-200">
                            TIER {group.tier}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setShowFixturesGroupId(isFixturesOpen ? null : group.groupId)
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-white/15 cursor-pointer"
                      >
                        <span>Fixtures ({group.fixtures.length})</span>
                        {isFixturesOpen ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        )}
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs tabular-nums">
                        <thead>
                          <tr className="border-b border-white/10 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                            <th className="py-1.5 pl-3 pr-1">#</th>
                            <th className="py-1.5 px-1">Nation</th>
                            <th className="py-1.5 px-1 text-center">P</th>
                            <th className="py-1.5 px-1 text-center">W</th>
                            <th className="py-1.5 px-1 text-center">D</th>
                            <th className="py-1.5 px-1 text-center">L</th>
                            <th className="py-1.5 px-1 text-center">GD</th>
                            <th className="py-1.5 px-1.5 text-center">PTS</th>
                            <th className="py-1.5 pl-1 pr-3 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/6">
                          {group.standings.map((row, idx) => {
                            const isUserTeam = row.teamId === playerTeamId;
                            const statusBadge = getStandingStatusBadge(row.qualificationStatus);
                            return (
                              <tr
                                key={row.teamId}
                                className={
                                  isUserTeam
                                    ? 'bg-sky-500/18 text-white font-extrabold'
                                    : 'text-slate-200 hover:bg-white/5'
                                }
                              >
                                <td className="py-1.5 pl-3 pr-1 font-clock text-[11px] text-slate-400">
                                  {idx + 1}
                                </td>
                                <td className="py-1.5 px-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-clock text-[10px] font-black text-sky-300/90">
                                      {row.teamCode}
                                    </span>
                                    <span className="truncate max-w-[130px] font-semibold">
                                      {row.teamName}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-1.5 px-1 text-center font-clock text-[11px]">
                                  {row.played}
                                </td>
                                <td className="py-1.5 px-1 text-center font-clock text-[11px]">
                                  {row.won}
                                </td>
                                <td className="py-1.5 px-1 text-center font-clock text-[11px]">
                                  {row.drawn}
                                </td>
                                <td className="py-1.5 px-1 text-center font-clock text-[11px]">
                                  {row.lost}
                                </td>
                                <td className="py-1.5 px-1 text-center font-clock text-[11px]">
                                  {row.gd > 0 ? `+${row.gd}` : row.gd}
                                </td>
                                <td className="py-1.5 px-1.5 text-center font-clock text-xs font-black text-white">
                                  {row.pts}
                                </td>
                                <td className="py-1.5 pl-1 pr-3 text-right">
                                  {statusBadge ? (
                                    <span
                                      className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider ${statusBadge.classes}`}
                                    >
                                      {statusBadge.short}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-slate-500">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {isFixturesOpen && (
                      <div className="border-t border-white/10 bg-[#071122] px-3 py-2 space-y-1 max-h-[180px] overflow-y-auto">
                        {group.fixtures.map((fx) => (
                          <div
                            key={fx.fixtureId}
                            className="flex items-center justify-between gap-2 text-[11px] py-0.5 border-b border-white/5 last:border-b-0"
                          >
                            <span className="font-clock text-[10px] text-slate-400 shrink-0">
                              Wk {fx.windowWeekNumber}
                            </span>
                            <span className="truncate text-right flex-1 font-semibold text-slate-200">
                              {fx.homeTeamCode}
                            </span>
                            <span className="rounded bg-white/8 px-2 py-0.5 font-clock text-[11px] font-black text-white shrink-0">
                              {fx.status === 'completed'
                                ? `${fx.homeGoals} - ${fx.awayGoals}`
                                : 'vs'}
                            </span>
                            <span className="truncate text-left flex-1 font-semibold text-slate-200">
                              {fx.awayTeamCode}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Knockout & Play-off Stage */}
          {knockoutRounds.length > 0 && (
            <div data-testid="pc-intl-knockout-bracket" className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                <Shield className="h-3.5 w-3.5" />
                <span>Play-off &amp; Knockout Bracket</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {knockoutRounds.map(({ round, matches }) => (
                  <div
                    key={round}
                    className="rounded-xl border border-white/12 bg-[#091529] p-3 space-y-2"
                  >
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                      {round}
                    </div>
                    <div className="space-y-1.5">
                      {matches.map((m) => (
                        <div
                          key={m.matchId}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0d1c34] px-2.5 py-1.5 text-xs"
                        >
                          <span
                            className={`truncate flex-1 text-right font-semibold ${
                              m.winnerTeamId === m.homeTeamId
                                ? 'text-emerald-300 font-extrabold'
                                : 'text-slate-200'
                            }`}
                          >
                            {m.homeTeamName}
                          </span>
                          <span className="rounded bg-black/40 px-2 py-0.5 font-clock text-[11px] font-black text-white shrink-0">
                            {m.status === 'completed'
                              ? `${m.homeGoals} - ${m.awayGoals}`
                              : `Wk ${m.windowWeekNumber}`}
                          </span>
                          <span
                            className={`truncate flex-1 text-left font-semibold ${
                              m.winnerTeamId === m.awayTeamId
                                ? 'text-emerald-300 font-extrabold'
                                : 'text-slate-200'
                            }`}
                          >
                            {m.awayTeamName}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* FIFA International Calendar Windows */}
      <div
        data-testid="pc-intl-calendar-windows"
        className="rounded-xl border border-white/14 bg-[#0b182e] p-3.5 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-300">
            <Calendar className="h-3.5 w-3.5" />
            <span>Season {world.seasonLabel} FIFA International Windows</span>
          </div>
          <span className="text-[10px] font-bold text-slate-400">
            Synced with Club Match Schedule
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {world.calendarWindows.map((win) => {
            const completed = win.weekNumber <= world.simulatedThroughWeek;
            return (
              <div
                key={win.weekNumber}
                className={`rounded-lg border p-2.5 text-xs ${
                  completed
                    ? 'border-emerald-400/30 bg-emerald-500/8'
                    : 'border-white/12 bg-[#091529]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-clock text-[10px] font-black uppercase text-sky-300">
                    Wk {win.weekNumber} · {win.monthLabel}
                  </span>
                  {completed && (
                    <span className="text-[9px] font-extrabold uppercase text-emerald-300">
                      Done
                    </span>
                  )}
                </div>
                <div className="mt-1 font-bold text-white leading-snug">{win.windowName}</div>
                <p className="mt-0.5 text-[10px] font-medium text-slate-400 line-clamp-2">
                  {win.headlineSummary}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Past Champions Log (multi-season) */}
      {world.pastChampions.length > 0 && (
        <div className="rounded-xl border border-amber-400/25 bg-amber-500/8 p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
            <Award className="h-3.5 w-3.5" />
            <span>Career International Roll of Honour</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {world.pastChampions.slice(0, 6).map((champ, idx) => (
              <div
                key={`${champ.seasonLabel}-${champ.competitionName}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/25 bg-[#091529]/90 px-2.5 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-bold text-white">{champ.competitionName}</div>
                  <div className="text-[10px] font-semibold text-slate-400">
                    {champ.seasonLabel} · {champ.confederation}
                  </div>
                </div>
                <span className="shrink-0 font-display text-sm font-extrabold text-amber-300">
                  {champ.championTeamName}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Official Competition Governance & Honest Data Coverage Disclosure */}
      <div className="rounded-xl border border-white/12 bg-[#0b182e]/85 overflow-hidden">
        <button
          type="button"
          data-testid="pc-intl-governance-toggle"
          onClick={() => setShowGovernance((prev) => !prev)}
          aria-expanded={showGovernance}
          className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-white/5 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-200">
            <Info className="h-3.5 w-3.5 text-sky-300 shrink-0" />
            <span>Official FIFA &amp; Confederation Calendar Rules ({OFFICIAL_INTERNATIONAL_COMPETITION_CATALOG.length})</span>
          </div>
          {showGovernance ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {showGovernance && (
          <div
            data-testid="pc-intl-governance-list"
            className="border-t border-white/10 p-3 grid grid-cols-1 md:grid-cols-2 gap-2"
          >
            {OFFICIAL_INTERNATIONAL_COMPETITION_CATALOG.map((item) => {
              const badge = getCatalogStatusMeta(item.status);
              return (
                <div
                  key={item.id}
                  className="rounded-lg border border-white/10 bg-[#091529] p-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white">
                      {item.name}{' '}
                      <span className="text-[10px] font-bold text-slate-400">
                        ({item.confederation})
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-black uppercase ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="text-[11px] font-medium text-slate-300 leading-relaxed">
                    {item.summary}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

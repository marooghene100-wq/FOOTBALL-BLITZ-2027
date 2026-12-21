import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Scale,
  Search,
  Shield,
  Star,
  Users,
  X,
} from 'lucide-react';
import {
  getCachedOfflineLeagueSquads,
  getOfflineClubById,
  getOfflineClubs,
  getOfflineClubsForLeague,
  getOfflineLeagueById,
  getOfflineLeagues,
  loadLeagueSquadsFromLocalDb,
} from '../../data/football/offlineDb';
import { getRatingColorClass } from '../../data/football/ratings';
import type { ClubMeta, LeagueId, PlayerRecord } from '../../data/football/types';
import {
  clubToVisualMeta,
  realClubToClubDefinition,
  type CareerDifficultyLevel,
} from '../../game/clubs';
import {
  buildCreatedPlayerRecord,
  getCareerDifficultyConfig,
  type CareerPositionCode,
  type PlayerCareerDraft,
} from '../../game/playerCareer';
import {
  computeClubReputation,
  evaluatePositionCompetition,
  type CareerSquadRole,
  type PositionCompetitionAnalysis,
} from '../../game/playerCareerClub';
import { TeamCrest } from '../TeamCrest';
import { StadiumMenuBackdrop } from './StadiumMenuBackdrop';

interface PlayerCareerClubSelectProps {
  draft: PlayerCareerDraft;
  difficulty?: CareerDifficultyLevel;
  initialClubId?: string | null;
  onBackToCreate: () => void;
  onSelectClub: (club: ClubMeta, analysis: PositionCompetitionAnalysis) => void;
}

type SortMode = 'reputation' | 'opportunity' | 'overall';

export function getSquadRoleBadgeClass(role: CareerSquadRole): string {
  switch (role) {
    case 'First Team Prospect':
      return 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200';
    case 'Rotation Player':
      return 'border-sky-400/50 bg-sky-500/20 text-sky-200';
    case 'Squad Player':
      return 'border-amber-400/50 bg-amber-500/20 text-amber-200';
    case 'Development Prospect':
    default:
      return 'border-slate-400/45 bg-slate-500/20 text-slate-200';
  }
}

function renderStars(stars: number): string {
  const full = Math.floor(stars);
  const half = stars - full >= 0.5 ? '½' : '';
  return `${'★'.repeat(full)}${half}`;
}

export const PlayerCareerClubSelect: React.FC<PlayerCareerClubSelectProps> = ({
  draft,
  difficulty = 'normal',
  initialClubId,
  onBackToCreate,
  onSelectClub,
}) => {
  const leagues = useMemo(() => getOfflineLeagues(), []);
  const allClubs = useMemo(() => getOfflineClubs(), []);

  const previewPlayer = useMemo(
    () => buildCreatedPlayerRecord(draft, { playerId: 'pc-club-preview', difficulty }),
    [draft, difficulty]
  );
  const diffCfg = getCareerDifficultyConfig(difficulty);

  const initialClub = useMemo(
    () => (initialClubId ? allClubs.find((c) => c.id === initialClubId) ?? null : null),
    [allClubs, initialClubId]
  );

  const [activeLeagueId, setActiveLeagueId] = useState<LeagueId | 'all'>(
    initialClub?.leagueId ?? leagues[0]?.id ?? 'premier-league'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('reputation');
  const [selectedClubId, setSelectedClubId] = useState<string>(
    initialClub?.id ?? getOfflineClubsForLeague(leagues[0]?.id ?? 'premier-league')[0]?.id ?? allClubs[0].id
  );
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  // Squads loaded lazily per league from local offline database
  const [squadsByLeague, setSquadsByLeague] = useState<
    Partial<Record<LeagueId, Record<string, PlayerRecord[]>>>
  >(() => {
    const initial: Partial<Record<LeagueId, Record<string, PlayerRecord[]>>> = {};
    for (const lg of leagues) {
      const cached = getCachedOfflineLeagueSquads(lg.id);
      if (cached) initial[lg.id] = cached;
    }
    return initial;
  });
  const [loadingLeagues, setLoadingLeagues] = useState(false);

  // Ensure squads for the active league (or all 12 leagues when searching across all competitions) are loaded
  useEffect(() => {
    let cancelled = false;
    const neededLeagues: LeagueId[] =
      activeLeagueId === 'all' || searchQuery.trim().length > 0
        ? leagues.map((l) => l.id).filter((id) => !squadsByLeague[id])
        : !squadsByLeague[activeLeagueId]
          ? [activeLeagueId]
          : [];

    // Also make sure selectedClub's league and compared clubs' leagues are loaded
    const extraLeagueIds = new Set<LeagueId>(neededLeagues);
    const selClub = allClubs.find((c) => c.id === selectedClubId);
    if (selClub && !squadsByLeague[selClub.leagueId]) {
      extraLeagueIds.add(selClub.leagueId);
    }
    for (const cid of compareIds) {
      const c = allClubs.find((x) => x.id === cid);
      if (c && !squadsByLeague[c.leagueId]) extraLeagueIds.add(c.leagueId);
    }

    const toFetch = Array.from(extraLeagueIds);
    if (toFetch.length === 0) return;

    setLoadingLeagues(true);
    Promise.all(
      toFetch.map(async (lgId) => {
        const data = await loadLeagueSquadsFromLocalDb(lgId);
        return [lgId, data] as const;
      })
    )
      .then((entries) => {
        if (cancelled) return;
        setSquadsByLeague((prev) => {
          const next = { ...prev };
          for (const [lgId, data] of entries) {
            next[lgId] = data;
          }
          return next;
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingLeagues(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeLeagueId, searchQuery, selectedClubId, compareIds, leagues, allClubs, squadsByLeague]);

  const getSquadForClub = (club: ClubMeta): PlayerRecord[] => {
    return squadsByLeague[club.leagueId]?.[club.id] ?? [];
  };

  const getAnalysisForClub = (club: ClubMeta): PositionCompetitionAnalysis | null => {
    const squad = getSquadForClub(club);
    if (squad.length === 0) return null;
    return evaluatePositionCompetition(previewPlayer, club, squad, difficulty);
  };

  // Filtered & sorted club list
  const visibleClubs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const baseList =
      q.length > 0 || activeLeagueId === 'all'
        ? allClubs
        : getOfflineClubsForLeague(activeLeagueId);

    const filtered = q
      ? baseList.filter((club) => {
          const league = getOfflineLeagueById(club.leagueId);
          return (
            club.name.toLowerCase().includes(q) ||
            club.shortName.toLowerCase().includes(q) ||
            club.code.toLowerCase().includes(q) ||
            club.country.toLowerCase().includes(q) ||
            league.name.toLowerCase().includes(q)
          );
        })
      : [...baseList];

    return filtered.sort((a, b) => {
      if (sortMode === 'overall') {
        return b.ratings.overall - a.ratings.overall || a.name.localeCompare(b.name);
      }
      if (sortMode === 'opportunity') {
        const sqA = squadsByLeague[a.leagueId]?.[a.id];
        const sqB = squadsByLeague[b.leagueId]?.[b.id];
        const oppA = sqA
          ? evaluatePositionCompetition(previewPlayer, a, sqA, difficulty).opportunityScore
          : 50;
        const oppB = sqB
          ? evaluatePositionCompetition(previewPlayer, b, sqB, difficulty).opportunityScore
          : 50;
        return oppB - oppA || b.ratings.overall - a.ratings.overall;
      }
      // reputation
      const repA = computeClubReputation(a).score;
      const repB = computeClubReputation(b).score;
      return repB - repA || b.ratings.overall - a.ratings.overall;
    });
  }, [activeLeagueId, searchQuery, sortMode, allClubs, squadsByLeague, previewPlayer, difficulty]);

  // Keep selected club synced if user switches league and wants instant preview
  const selectedClub = useMemo(
    () => allClubs.find((c) => c.id === selectedClubId) ?? visibleClubs[0] ?? allClubs[0],
    [allClubs, selectedClubId, visibleClubs]
  );

  const selectedLeague = useMemo(
    () => getOfflineLeagueById(selectedClub.leagueId),
    [selectedClub]
  );
  const selectedReputation = useMemo(
    () => computeClubReputation(selectedClub, selectedLeague),
    [selectedClub, selectedLeague]
  );
  const selectedAnalysis = useMemo(
    () => getAnalysisForClub(selectedClub),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedClub, squadsByLeague, previewPlayer, difficulty]
  );

  const toggleCompare = (clubId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(clubId)) return prev.filter((id) => id !== clubId);
      if (prev.length >= 3) return [...prev.slice(1), clubId];
      return [...prev, clubId];
    });
  };

  const comparedClubs = useMemo(
    () => compareIds.map((id) => getOfflineClubById(id)),
    [compareIds]
  );

  const handleConfirmClubSelection = (club: ClubMeta) => {
    const squad = getSquadForClub(club);
    const analysis = evaluatePositionCompetition(previewPlayer, club, squad, difficulty);
    onSelectClub(club, analysis);
  };

  const posCode = previewPlayer.primaryPosition as CareerPositionCode;

  return (
    <div
      data-testid="player-career-club-select"
      className="absolute inset-0 z-30 flex flex-col overflow-hidden"
    >
      <StadiumMenuBackdrop />

      <div className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="mx-auto flex w-full max-w-[1260px] flex-col gap-3.5 px-3 py-3 sm:px-5 sm:py-4 pb-24">
          {/* Header */}
          <header className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              data-testid="pc-club-back-btn"
              onClick={onBackToCreate}
              className="flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[#3b5272] bg-gradient-to-b from-[#25354c] to-[#131e2e] px-3.5 py-2 font-display text-base sm:text-lg font-extrabold tracking-wider text-white shadow-[0_4px_0_#09101a,0_8px_16px_rgba(0,0,0,0.35)] hover:brightness-110 active:translate-y-0.5 transition-transform whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5 text-sky-300 shrink-0" />
              <span>EDIT PLAYER</span>
            </button>

            {/* Created Player Chip */}
            <div className="flex items-center gap-2.5 rounded-xl border border-sky-400/35 bg-[#0b182e]/95 px-3 py-1.5">
              <span className="rounded bg-sky-500/25 border border-sky-400/40 px-1.5 py-0.5 text-xs font-extrabold text-sky-200">
                {posCode}
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-white truncate max-w-[160px] sm:max-w-[220px]">
                {previewPlayer.fullName}
              </span>
              <span
                className={`rounded-md px-1.5 py-0.5 font-clock text-sm font-black tabular-nums ${getRatingColorClass(
                  previewPlayer.overall
                )}`}
              >
                {previewPlayer.overall}
              </span>
            </div>

            <div className="flex flex-col items-end text-right leading-none ml-auto sm:ml-0">
              <span className="font-display text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.14em] text-[#facc15]">
                STEP 3 OF 4 · {diffCfg.label.toUpperCase()} DIFFICULTY
              </span>
              <h1
                className="font-display text-xl sm:text-3xl font-extrabold tracking-wider text-white"
                style={{ textShadow: '0 3px 0 #0b1629' }}
              >
                SELECT STARTING CLUB
              </h1>
            </div>
          </header>

          {/* Competition Tabs + Search + Sort */}
          <section className="rounded-2xl border-2 border-white/18 bg-[#0b182e]/95 p-3 sm:p-4 space-y-3 shadow-[0_12px_28px_rgba(4,12,28,0.55)]">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  data-testid="pc-club-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search all 230 clubs, countries, or competitions..."
                  className="min-h-[44px] w-full rounded-xl border border-white/18 bg-[#091529] pl-9 pr-9 py-2 text-sm font-semibold text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear club search"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-300 hover:bg-white/10 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto">
                {(
                  [
                    { id: 'reputation', label: 'Reputation' },
                    { id: 'opportunity', label: 'Best Chance' },
                    { id: 'overall', label: 'Squad OVR' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`pc-sort-${opt.id}`}
                    onClick={() => setSortMode(opt.id)}
                    className={`min-h-[44px] rounded-xl border px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider whitespace-nowrap transition-colors cursor-pointer ${
                      sortMode === opt.id
                        ? 'border-sky-300 bg-sky-500/25 text-white'
                        : 'border-white/15 bg-[#091529] text-slate-300 hover:border-white/30'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* All Pyramid Divisions Selector */}
            <div
              role="tablist"
              aria-label="Competitions"
              className="flex gap-1.5 overflow-x-auto pb-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeLeagueId === 'all'}
                data-testid="pc-league-tab-all"
                onClick={() => {
                  setActiveLeagueId('all');
                }}
                className={`min-h-[40px] shrink-0 rounded-xl border px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider whitespace-nowrap transition-colors cursor-pointer ${
                  activeLeagueId === 'all'
                    ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                    : 'border-white/14 bg-[#091529] text-slate-300 hover:border-white/30'
                }`}
              >
                All {leagues.length} Divisions ({allClubs.length})
              </button>
              {leagues.map((lg) => {
                const active = activeLeagueId === lg.id;
                return (
                  <button
                    key={lg.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`pc-league-tab-${lg.id}`}
                    onClick={() => {
                      setActiveLeagueId(lg.id);
                      setSearchQuery('');
                      const leagueClubs = getOfflineClubsForLeague(lg.id);
                      if (leagueClubs.length > 0) {
                        setSelectedClubId(leagueClubs[0].id);
                      }
                    }}
                    className={`min-h-[40px] shrink-0 rounded-xl border px-3 py-1.5 text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'border-sky-300 bg-sky-500/25 text-white'
                        : 'border-white/14 bg-[#091529] text-slate-300 hover:border-white/30'
                    }`}
                  >
                    {lg.tier > 1 ? `T${lg.tier} · ` : ''}
                    {lg.name}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Main 2-Column Layout: Club Browser + Selected Club Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* LEFT: Club List (7 cols) */}
            <div className="lg:col-span-7 space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                  {visibleClubs.length} {visibleClubs.length === 1 ? 'Club' : 'Clubs'} Available
                  {loadingLeagues ? ' · Loading squads...' : ''}
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  Any club can be selected · Tap Compare to pin up to 3
                </span>
              </div>

              {visibleClubs.length === 0 ? (
                <div className="rounded-2xl border border-white/15 bg-[#0b182e]/90 p-8 text-center">
                  <p className="font-display text-xl font-extrabold text-white">No clubs match your search</p>
                  <p className="mt-1 text-xs font-semibold text-slate-400">
                    Try searching another club, league, or country.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {visibleClubs.map((club) => {
                    const isSelected = club.id === selectedClub.id;
                    const isCompared = compareIds.includes(club.id);
                    const league = getOfflineLeagueById(club.leagueId);
                    const rep = computeClubReputation(club, league);
                    const analysis = getAnalysisForClub(club);
                    const visual = clubToVisualMeta(realClubToClubDefinition(club), 'home');

                    return (
                      <div
                        key={club.id}
                        data-testid={`pc-club-card-${club.id}`}
                        className={`rounded-2xl border-2 p-3 transition-all ${
                          isSelected
                            ? 'border-sky-300 bg-[#112648] shadow-[0_0_20px_rgba(56,189,248,0.28)]'
                            : 'border-white/14 bg-[#0b182e]/92 hover:border-white/30'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedClubId(club.id)}
                          className="w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-300 rounded-lg"
                        >
                          <div className="flex items-center gap-2.5">
                            <TeamCrest team="blue" visual={visual} size={42} className="shrink-0" />
                            <div className="min-w-0 flex-1">
                              <h3 className="truncate font-display text-lg font-extrabold tracking-wide text-white leading-tight">
                                {club.name}
                              </h3>
                              <p className="truncate text-[11px] font-semibold text-slate-300">
                                {league.shortName} · {club.country}
                              </p>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                                <span>{renderStars(rep.stars)}</span>
                                <span className="text-slate-400 font-semibold">{rep.label}</span>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-lg px-2 py-1 font-clock text-lg font-black tabular-nums ${getRatingColorClass(
                                club.ratings.overall
                              )}`}
                            >
                              {club.ratings.overall}
                            </span>
                          </div>

                          {/* Squad strength & position competition row */}
                          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                            <div className="flex items-center gap-2 text-[11px] font-bold text-slate-300 tabular-nums">
                              <span>ATT {club.ratings.attack}</span>
                              <span>MID {club.ratings.midfield}</span>
                              <span>DEF {club.ratings.defence}</span>
                            </div>
                            <span className="text-[11px] font-bold text-sky-200 whitespace-nowrap">
                              {analysis
                                ? `${analysis.competitorCount} at ${posCode}`
                                : `Checking ${posCode}...`}
                            </span>
                          </div>
                        </button>

                        <div className="mt-2 flex items-center justify-between gap-2">
                          {analysis ? (
                            <span
                              className={`truncate rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${getSquadRoleBadgeClass(
                                analysis.expectedRole
                              )}`}
                            >
                              {analysis.expectedRole}
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-400">
                              Evaluating role...
                            </span>
                          )}

                          <button
                            type="button"
                            data-testid={`pc-compare-toggle-${club.id}`}
                            aria-pressed={isCompared}
                            onClick={() => toggleCompare(club.id)}
                            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider transition-colors cursor-pointer ${
                              isCompared
                                ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                                : 'border-white/15 bg-[#091529] text-slate-300 hover:border-white/35 hover:text-white'
                            }`}
                          >
                            {isCompared ? <Check className="h-3.5 w-3.5" /> : <Scale className="h-3.5 w-3.5" />}
                            <span>{isCompared ? 'Pinned' : 'Compare'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* RIGHT: Selected Club Inspector (5 cols, sticky on desktop) */}
            <aside
              data-testid="pc-selected-club-inspector"
              className="lg:col-span-5 lg:sticky lg:top-4 overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34]/96 shadow-[0_18px_44px_rgba(4,12,28,0.72)] ring-2 ring-[#2563eb]/50"
            >
              {/* Blue Header */}
              <div
                className="px-4 py-3 flex items-center gap-3"
                style={{
                  background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                  borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
                }}
              >
                <TeamCrest
                  team="blue"
                  visual={clubToVisualMeta(realClubToClubDefinition(selectedClub), 'home')}
                  size={52}
                  className="shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <h2
                    data-testid="pc-inspector-club-name"
                    className="truncate font-display text-2xl font-extrabold tracking-wide text-white leading-tight"
                    style={{ textShadow: '0 2px 0 #0a2658' }}
                  >
                    {selectedClub.name}
                  </h2>
                  <p className="truncate text-xs font-bold text-sky-100/95">
                    {selectedLeague.name} · {selectedClub.country}
                  </p>
                  <p className="truncate text-[11px] font-semibold text-sky-100/80">
                    {selectedClub.stadium} · {selectedClub.defaultFormation}
                  </p>
                </div>
              </div>

              <div className="p-4 space-y-4">
                {/* Reputation & Squad Strength */}
                <div className="grid grid-cols-4 gap-2">
                  <div className="rounded-xl border border-white/12 bg-[#091529] p-2 text-center">
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">OVR</span>
                    <span className="font-clock text-xl font-black text-white tabular-nums">
                      {selectedClub.ratings.overall}
                    </span>
                  </div>
                  <div className="rounded-xl border border-white/12 bg-[#091529] p-2 text-center">
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">ATT</span>
                    <span className="font-clock text-xl font-black text-rose-300 tabular-nums">
                      {selectedClub.ratings.attack}
                    </span>
                  </div>
                  <div className="rounded-xl border border-white/12 bg-[#091529] p-2 text-center">
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">MID</span>
                    <span className="font-clock text-xl font-black text-emerald-300 tabular-nums">
                      {selectedClub.ratings.midfield}
                    </span>
                  </div>
                  <div className="rounded-xl border border-white/12 bg-[#091529] p-2 text-center">
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">DEF</span>
                    <span className="font-clock text-xl font-black text-sky-300 tabular-nums">
                      {selectedClub.ratings.defence}
                    </span>
                  </div>
                </div>

                {/* Club Reputation Row */}
                <div className="flex items-center justify-between rounded-xl border border-white/12 bg-[#091529] px-3 py-2">
                  <div className="flex items-center gap-2">
                    <Star className="h-4 w-4 text-amber-300 fill-amber-300 shrink-0" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                      Club Reputation
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-extrabold text-amber-300">
                      {renderStars(selectedReputation.stars)} ({selectedReputation.label})
                    </span>
                  </div>
                </div>

                {/* Position Competition & Expected Role */}
                <div className="rounded-2xl border border-sky-400/30 bg-[#091529]/95 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Users className="h-4 w-4 text-sky-300 shrink-0" />
                      <span className="text-xs font-extrabold uppercase tracking-wider text-sky-200">
                        {posCode} Position Competition
                      </span>
                    </div>
                    {selectedAnalysis && (
                      <span className="text-xs font-extrabold text-white tabular-nums">
                        {selectedAnalysis.competitorCount}{' '}
                        {selectedAnalysis.competitorCount === 1 ? 'Competitor' : 'Competitors'}
                      </span>
                    )}
                  </div>

                  {selectedAnalysis ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          data-testid="pc-inspector-expected-role"
                          className={`rounded-lg border px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider ${getSquadRoleBadgeClass(
                            selectedAnalysis.expectedRole
                          )}`}
                        >
                          {selectedAnalysis.expectedRole}
                        </span>
                        <span className="text-xs font-bold text-slate-300 tabular-nums">
                          Projected Depth: #{selectedAnalysis.projectedDepthRank} · Chance{' '}
                          {selectedAnalysis.opportunityScore}%
                        </span>
                      </div>

                      <p className="text-xs font-semibold text-slate-300 leading-relaxed">
                        {selectedAnalysis.roleSummary}
                      </p>

                      {/* Competing players list from real club squad */}
                      <div className="space-y-1.5 pt-1 border-t border-white/10">
                        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          Existing Players Competing for {posCode}
                        </span>
                        {selectedAnalysis.competitors.length === 0 ? (
                          <p className="text-xs font-semibold text-emerald-300">
                            No natural specialists currently listed at {posCode}.
                          </p>
                        ) : (
                          <div className="space-y-1 max-h-[168px] overflow-y-auto pr-1">
                            {selectedAnalysis.competitors.slice(0, 5).map((comp) => (
                              <div
                                key={comp.id}
                                className="flex items-center justify-between rounded-lg border border-white/8 bg-[#0e1f3a] px-2.5 py-1.5 text-xs"
                              >
                                <div className="min-w-0 flex items-center gap-2">
                                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-200">
                                    {comp.primaryPosition}
                                  </span>
                                  <span className="truncate font-bold text-white">
                                    {comp.fullName}
                                  </span>
                                </div>
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 font-clock text-xs font-black tabular-nums ${getRatingColorClass(
                                    comp.overall
                                  )}`}
                                >
                                  {comp.overall}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <p className="text-[11px] font-semibold text-slate-400 italic">
                        Expected role reflects initial squad competition — starting places are earned through match selection, not guaranteed.
                      </p>
                    </>
                  ) : (
                    <p className="text-xs font-semibold text-slate-400">
                      Loading squad depth for {selectedClub.name}...
                    </p>
                  )}
                </div>

                {/* Action Row */}
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    data-testid="pc-club-select-continue-btn"
                    disabled={!selectedAnalysis}
                    onClick={() => handleConfirmClubSelection(selectedClub)}
                    className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-5 py-3 font-display text-2xl font-extrabold tracking-wider text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.55),0_4px_0_#0b4512,0_8px_18px_rgba(0,0,0,0.35)] hover:brightness-105 active:translate-y-0.5 transition-transform disabled:opacity-50 cursor-pointer"
                    style={{ textShadow: '0 2px 0 #0a4410' }}
                  >
                    <Shield className="h-5 w-5 shrink-0" />
                    <span>SELECT {selectedClub.shortName.toUpperCase()}</span>
                    <ArrowRight className="h-5 w-5 shrink-0" />
                  </button>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>

      {/* Floating Compare Tray when 1+ clubs pinned */}
      {compareIds.length > 0 && (
        <div
          data-testid="pc-compare-tray"
          className="fixed bottom-3 left-1/2 z-40 w-[calc(100%-24px)] max-w-[780px] -translate-x-1/2 rounded-2xl border-2 border-amber-300/75 bg-[#091529]/96 px-3.5 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.75)] backdrop-blur-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                Compare ({compareIds.length}/3):
              </span>
              {comparedClubs.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#122645] px-2 py-1 text-xs font-bold text-white"
                >
                  <span>{c.shortName}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${c.name} from comparison`}
                    onClick={() => toggleCompare(c.id)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="min-h-[38px] rounded-lg border border-white/20 bg-white/8 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-slate-200 hover:bg-white/15 cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                data-testid="pc-open-compare-btn"
                disabled={compareIds.length < 2}
                onClick={() => setCompareOpen(true)}
                className="min-h-[38px] rounded-lg border border-amber-300/70 bg-amber-400 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:brightness-105 disabled:opacity-45 cursor-pointer"
              >
                Compare Clubs
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Side-by-Side Club Comparison Modal */}
      {compareOpen && comparedClubs.length >= 2 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Compare clubs"
          data-testid="pc-compare-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 sm:p-5 backdrop-blur-sm"
        >
          <div className="w-full max-w-[960px] max-h-[90vh] flex flex-col overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34] shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
            <div
              className="flex items-center justify-between px-4 py-3 sm:px-5"
              style={{
                background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
              }}
            >
              <div>
                <h2 className="font-display text-2xl font-extrabold tracking-wider text-white leading-none">
                  CLUB COMPARISON · {posCode}
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-sky-100">
                  Comparing playing-time outlook for {previewPlayer.fullName} ({previewPlayer.overall} OVR)
                </p>
              </div>
              <button
                type="button"
                data-testid="pc-close-compare-btn"
                aria-label="Close comparison"
                onClick={() => setCompareOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/30 bg-[#0b182e]/60 text-white hover:bg-[#0b182e] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-4 sm:p-5">
              <div
                className={`grid gap-3 ${
                  comparedClubs.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 md:grid-cols-3'
                }`}
              >
                {comparedClubs.map((club) => {
                  const lg = getOfflineLeagueById(club.leagueId);
                  const rep = computeClubReputation(club, lg);
                  const analysis = getAnalysisForClub(club);
                  const visual = clubToVisualMeta(realClubToClubDefinition(club), 'home');

                  return (
                    <div
                      key={club.id}
                      className="flex flex-col justify-between rounded-2xl border border-white/18 bg-[#091529] p-4 space-y-3"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center gap-3">
                          <TeamCrest team="blue" visual={visual} size={46} className="shrink-0" />
                          <div className="min-w-0">
                            <h3 className="truncate font-display text-xl font-extrabold text-white">
                              {club.name}
                            </h3>
                            <p className="truncate text-xs font-semibold text-slate-300">
                              {lg.name} · {club.country}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1.5 text-xs">
                          <div className="flex justify-between border-b border-white/10 pb-1">
                            <span className="text-slate-400 font-semibold">Reputation</span>
                            <span className="font-extrabold text-amber-300">
                              {renderStars(rep.stars)} {rep.label}
                            </span>
                          </div>
                          <div className="flex justify-between border-b border-white/10 pb-1">
                            <span className="text-slate-400 font-semibold">Squad Strength</span>
                            <span className="font-clock font-black text-white tabular-nums">
                              {club.ratings.overall} ({club.ratings.attack}/{club.ratings.midfield}/{club.ratings.defence})
                            </span>
                          </div>
                          <div className="flex justify-between border-b border-white/10 pb-1">
                            <span className="text-slate-400 font-semibold">{posCode} Competitors</span>
                            <span className="font-extrabold text-white tabular-nums">
                              {analysis ? analysis.competitorCount : '—'}
                            </span>
                          </div>
                          <div className="flex justify-between border-b border-white/10 pb-1">
                            <span className="text-slate-400 font-semibold">Top Rival OVR</span>
                            <span className="font-clock font-black text-sky-200 tabular-nums">
                              {analysis ? analysis.topCompetitorOvr : '—'}
                            </span>
                          </div>
                          <div className="flex justify-between border-b border-white/10 pb-1">
                            <span className="text-slate-400 font-semibold">Projected Depth</span>
                            <span className="font-extrabold text-white tabular-nums">
                              {analysis ? `#${analysis.projectedDepthRank}` : '—'}
                            </span>
                          </div>
                          <div className="flex justify-between border-b border-white/10 pb-1">
                            <span className="text-slate-400 font-semibold">Chance Score</span>
                            <span className="font-clock font-black text-emerald-300 tabular-nums">
                              {analysis ? `${analysis.opportunityScore}%` : '—'}
                            </span>
                          </div>
                        </div>

                        {analysis && (
                          <div className="pt-1">
                            <span
                              className={`inline-block rounded-lg border px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider ${getSquadRoleBadgeClass(
                                analysis.expectedRole
                              )}`}
                            >
                              {analysis.expectedRole}
                            </span>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setCompareOpen(false);
                          handleConfirmClubSelection(club);
                        }}
                        className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-3 py-2 font-display text-lg font-extrabold tracking-wider text-white hover:brightness-105 cursor-pointer"
                      >
                        <span>SIGN FOR {club.shortName.toUpperCase()}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

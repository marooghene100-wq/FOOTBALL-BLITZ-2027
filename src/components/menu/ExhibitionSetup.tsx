import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Loader2,
  MapPin,
  Play,
  Search,
  Settings,
  Shirt,
  Shuffle,
  Shield,
  Users,
} from 'lucide-react';
import {
  buildBestLineupForFormation,
  resolveTeamLineup,
  swapPlayersById,
} from '../../data/football/formations';
import { loadClubSquad } from '../../data/football/loader';
import { getRatingColorClass } from '../../data/football/ratings';
import { useOfflineDatabase } from '../../hooks/useOfflineDatabase';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import type {
  ClubMeta,
  FormationId,
  LeagueId,
  MlsConference,
  PlayerRecord,
  PositionCode,
  ResolvedTeamLineup,
  TeamLineupSelection,
} from '../../data/football/types';
import {
  DIFFICULTY_OPTIONS,
  DURATION_OPTIONS,
  normalizeCareerDifficulty,
  realClubToClubDefinition,
  resolveExhibitionTeams,
  type DifficultyLevel,
  type ExhibitionConfig,
  type KitVariant,
} from '../../game/clubs';
import type { TeamId } from '../../game/types';
import { TeamCrest } from '../TeamCrest';
import { PlayerKitPreview } from './ExhibitionCardArtwork';
import { LineupPitchBoard } from './LineupPitchBoard';
import { PlayerProfileModal } from './PlayerProfileModal';
import { StadiumMenuBackdrop } from './StadiumMenuBackdrop';

export type ExhibitionStep = 'league' | 'club' | 'opponent' | 'lineup';

interface ExhibitionSetupProps {
  config: ExhibitionConfig;
  onChangeConfig: (next: ExhibitionConfig) => void;
  onBack: () => void;
  onOpenSettings: () => void;
  onStartMatch: (lineups?: Partial<Record<TeamId, ResolvedTeamLineup>>) => void;
}

const STEPS: readonly { id: ExhibitionStep; num: number; label: string }[] = [
  { id: 'league', num: 1, label: 'League' },
  { id: 'club', num: 2, label: 'Your Club' },
  { id: 'opponent', num: 3, label: 'Opponent' },
  { id: 'lineup', num: 4, label: 'Lineups & Kickoff' },
];

function clubToCrestVisual(club: ClubMeta) {
  return {
    clubId: club.id,
    crestShape: club.badge.shape,
    crestPrimary: club.badge.primary,
    crestSecondary: club.badge.secondary,
    crestAccent: club.badge.accent,
    crestPattern: club.badge.pattern,
    crestMonogram: club.badge.monogram,
  };
}

export const ExhibitionSetup: React.FC<ExhibitionSetupProps> = ({
  config,
  onChangeConfig,
  onBack,
  onOpenSettings,
  onStartMatch,
}) => {
  const db = useOfflineDatabase();
  const isOnline = useOnlineStatus();
  const allLeagues = db.leagues;
  const clubsByLeague = db.clubsByLeague;
  const realClubs = db.clubs;
  const findClubById = (id: string) => db.clubsById[id];
  const findLeagueById = (id: LeagueId) =>
    allLeagues.find((l) => l.id === id) ?? allLeagues[0];

  const [step, setStep] = useState<ExhibitionStep>('league');
  const [selectedLeagueId, setSelectedLeagueId] = useState<LeagueId>(
    config.homeLeagueId ?? findClubById(config.homeClubId)?.leagueId ?? 'premier-league'
  );
  const [opponentLeagueId, setOpponentLeagueId] = useState<LeagueId>(
    config.awayLeagueId ?? findClubById(config.awayClubId)?.leagueId ?? 'premier-league'
  );
  const [clubSearch, setClubSearch] = useState('');
  const [opponentSearch, setOpponentSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | 1 | 2 | 3 | 4>('all');
  const [mlsConferenceFilter, setMlsConferenceFilter] = useState<'All' | MlsConference>('All');
  const [opponentMlsConferenceFilter, setOpponentMlsConferenceFilter] = useState<'All' | MlsConference>('All');

  // Lazy-loaded real squads & customizable lineup selections
  const [homeSquad, setHomeSquad] = useState<PlayerRecord[] | null>(null);
  const [awaySquad, setAwaySquad] = useState<PlayerRecord[] | null>(null);
  const [loadingSquads, setLoadingSquads] = useState(false);

  const [homeSelection, setHomeSelection] = useState<TeamLineupSelection | null>(null);
  const [awaySelection, setAwaySelection] = useState<TeamLineupSelection | null>(null);

  const [editingSide, setEditingSide] = useState<'home' | 'away'>('home');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);
  const [profileModal, setProfileModal] = useState<{
    player: PlayerRecord;
    club: ClubMeta;
    effectiveOverall?: number;
    slotLabel?: PositionCode;
  } | null>(null);

  const homeClub: ClubMeta =
    findClubById(config.homeClubId) ?? clubsByLeague['premier-league'][0];
  const awayClub: ClubMeta =
    findClubById(config.awayClubId) ??
    clubsByLeague['la-liga'].find((c) => c.id !== homeClub.id) ??
    realClubs[1];

  const resolvedVisuals = useMemo(() => resolveExhibitionTeams(config), [config]);
  const effectiveAwayKitVariant: KitVariant = resolvedVisuals.resolvedAwayKit;

  // Load ONLY the selected home & away club squads from local offline database when entering Step 4
  useEffect(() => {
    if (step !== 'lineup') return;
    let cancelled = false;
    setLoadingSquads(true);

    Promise.all([loadClubSquad(homeClub.id), loadClubSquad(awayClub.id)])
      .then(([hPlayers, aPlayers]) => {
        if (cancelled) return;
        setHomeSquad(hPlayers);
        setAwaySquad(aPlayers);

        setHomeSelection((prev) =>
          prev && prev.clubId === homeClub.id
            ? prev
            : buildBestLineupForFormation(
                homeClub.id,
                hPlayers,
                config.homeFormation ?? homeClub.defaultFormation
              )
        );
        setAwaySelection((prev) =>
          prev && prev.clubId === awayClub.id
            ? prev
            : buildBestLineupForFormation(
                awayClub.id,
                aPlayers,
                config.awayFormation ?? awayClub.defaultFormation
              )
        );
        setSelectedPlayerId(null);
        setSwapSourceId(null);
        setLoadingSquads(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingSquads(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    step,
    db.revision,
    homeClub.id,
    awayClub.id,
    homeClub.defaultFormation,
    awayClub.defaultFormation,
    config.homeFormation,
    config.awayFormation,
  ]);

  const resolvedHomeLineup = useMemo<ResolvedTeamLineup | null>(() => {
    if (!homeSquad || !homeSelection || homeSelection.clubId !== homeClub.id) return null;
    return resolveTeamLineup(homeClub, homeSquad, homeSelection);
  }, [homeClub, homeSquad, homeSelection]);

  const resolvedAwayLineup = useMemo<ResolvedTeamLineup | null>(() => {
    if (!awaySquad || !awaySelection || awaySelection.clubId !== awayClub.id) return null;
    return resolveTeamLineup(awayClub, awaySquad, awaySelection);
  }, [awayClub, awaySquad, awaySelection]);

  const homeClubsFiltered = useMemo(() => {
    const list = clubsByLeague[selectedLeagueId] ?? [];
    const confFiltered =
      selectedLeagueId === 'mls' && mlsConferenceFilter !== 'All'
        ? list.filter((c) => c.conference === mlsConferenceFilter)
        : list;
    const q = clubSearch.trim().toLowerCase();
    if (!q) return confFiltered;
    return confFiltered.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        c.stadium.toLowerCase().includes(q) ||
        (c.conference && c.conference.toLowerCase().includes(q))
    );
  }, [clubsByLeague, selectedLeagueId, clubSearch, mlsConferenceFilter]);

  const opponentClubsFiltered = useMemo(() => {
    const list = clubsByLeague[opponentLeagueId] ?? [];
    const confFiltered =
      opponentLeagueId === 'mls' && opponentMlsConferenceFilter !== 'All'
        ? list.filter((c) => c.conference === opponentMlsConferenceFilter)
        : list;
    const q = opponentSearch.trim().toLowerCase();
    if (!q) return confFiltered;
    return confFiltered.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        c.stadium.toLowerCase().includes(q) ||
        (c.conference && c.conference.toLowerCase().includes(q))
    );
  }, [clubsByLeague, opponentLeagueId, opponentSearch, opponentMlsConferenceFilter]);

  const handleSelectLeague = (leagueId: LeagueId) => {
    setSelectedLeagueId(leagueId);
    setClubSearch('');
    setMlsConferenceFilter('All');
    setStep('club');
  };

  const handleSelectHomeClub = (club: ClubMeta) => {
    let nextAwayId = config.awayClubId;
    let nextAwayLeague = config.awayLeagueId ?? opponentLeagueId;
    // Prevent identical club matchup automatically
    if (nextAwayId === club.id) {
      const sameLeagueAlt = (clubsByLeague[club.leagueId] ?? []).find((c) => c.id !== club.id);
      if (sameLeagueAlt) {
        nextAwayId = sameLeagueAlt.id;
        nextAwayLeague = sameLeagueAlt.leagueId;
      }
    }
    setOpponentLeagueId(club.leagueId);
    setOpponentSearch('');
    setHomeSelection(null);
    onChangeConfig({
      ...config,
      homeLeagueId: club.leagueId,
      homeClubId: club.id,
      homeFormation: club.defaultFormation,
      awayLeagueId: nextAwayLeague,
      awayClubId: nextAwayId,
    });
    setStep('opponent');
  };

  const handleSelectOpponentClub = (club: ClubMeta) => {
    if (club.id === homeClub.id) return;
    setAwaySelection(null);
    onChangeConfig({
      ...config,
      awayLeagueId: club.leagueId,
      awayClubId: club.id,
      awayFormation: club.defaultFormation,
    });
    setEditingSide('home');
    setStep('lineup');
  };

  const handleRandomOpponent = () => {
    const pool = opponentClubsFiltered.filter((c) => c.id !== homeClub.id);
    const fallbackPool = (clubsByLeague[opponentLeagueId] ?? []).filter((c) => c.id !== homeClub.id);
    const source = pool.length > 0 ? pool : fallbackPool;
    if (source.length === 0) return;
    const pick = source[Math.floor(Math.random() * source.length)];
    handleSelectOpponentClub(pick);
  };

  const handleFormationChange = (side: 'home' | 'away', formation: FormationId) => {
    setSwapSourceId(null);
    if (side === 'home' && homeSquad) {
      setHomeSelection(buildBestLineupForFormation(homeClub.id, homeSquad, formation));
      onChangeConfig({ ...config, homeFormation: formation });
    } else if (side === 'away' && awaySquad) {
      setAwaySelection(buildBestLineupForFormation(awayClub.id, awaySquad, formation));
      onChangeConfig({ ...config, awayFormation: formation });
    }
  };

  const handleAutoPickBest = (side: 'home' | 'away') => {
    setSwapSourceId(null);
    if (side === 'home' && homeSquad && homeSelection) {
      setHomeSelection(buildBestLineupForFormation(homeClub.id, homeSquad, homeSelection.formation));
    } else if (side === 'away' && awaySquad && awaySelection) {
      setAwaySelection(buildBestLineupForFormation(awayClub.id, awaySquad, awaySelection.formation));
    }
  };

  const handlePlayerClick = (playerId: string) => {
    if (swapSourceId) {
      if (swapSourceId === playerId) {
        setSwapSourceId(null);
        return;
      }
      if (editingSide === 'home' && homeSelection) {
        setHomeSelection(swapPlayersById(homeSelection, swapSourceId, playerId));
      } else if (editingSide === 'away' && awaySelection) {
        setAwaySelection(swapPlayersById(awaySelection, swapSourceId, playerId));
      }
      setSelectedPlayerId(playerId);
      setSwapSourceId(null);
      return;
    }
    setSelectedPlayerId(playerId);
  };

  const handleStepBack = () => {
    if (step === 'league') {
      onBack();
    } else if (step === 'club') {
      setStep('league');
    } else if (step === 'opponent') {
      setStep('club');
    } else {
      setStep('opponent');
    }
  };

  const handleKickoffClick = () => {
    if (resolvedHomeLineup && resolvedAwayLineup) {
      onStartMatch({
        blue: resolvedHomeLineup,
        red: resolvedAwayLineup,
      });
    } else {
      onStartMatch();
    }
  };

  const activeLineup = editingSide === 'home' ? resolvedHomeLineup : resolvedAwayLineup;
  const activeKit =
    editingSide === 'home'
      ? config.homeKit === 'away'
        ? homeClub.awayKit
        : homeClub.homeKit
      : effectiveAwayKitVariant === 'away'
        ? awayClub.awayKit
        : awayClub.homeKit;

  const homeRatings = resolvedHomeLineup?.ratings ?? homeClub.ratings;
  const awayRatings = resolvedAwayLineup?.ratings ?? awayClub.ratings;
  const currentStepIdx = STEPS.findIndex((s) => s.id === step);

  const selectedLeagueMeta = findLeagueById(selectedLeagueId);

  return (
    <div
      data-testid="exhibition-setup"
      data-step={step}
      className="absolute inset-0 z-30 flex flex-col overflow-y-auto overflow-x-hidden select-none"
    >
      <StadiumMenuBackdrop dimmed />

      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-[1180px] flex-col gap-2.5 px-3 py-2 sm:px-5 sm:py-3">
        {/* Top Bar: Back + Title + Settings */}
        <header className="flex items-center justify-between gap-2 sm:gap-3">
          <button
            type="button"
            data-testid="setup-back-btn"
            onClick={handleStepBack}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl border-2 border-[#3b5272] bg-gradient-to-b from-[#25354c] to-[#131e2e] px-3 py-1.5 font-display text-base sm:text-lg font-extrabold tracking-wider text-white shadow-[0_4px_0_#09101a] hover:brightness-110 active:translate-y-0.5 transition-transform whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5 text-sky-300" strokeWidth={2.6} />
            <span>{step === 'league' ? 'MENU' : 'BACK'}</span>
          </button>

          <div className="text-center min-w-0">
            <h1
              className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-white leading-none truncate"
              style={{ textShadow: '0 3px 0 #091832' }}
            >
              EXHIBITION · 2026/27
            </h1>
            <p className="mt-0.5 text-[11px] sm:text-xs font-semibold text-sky-200/90">
              <span className="sm:hidden">
                {allLeagues.length} Divisions · {realClubs.length} Clubs · Local DB
              </span>
              <span className="hidden sm:inline">
                {allLeagues.length} Pyramid Divisions · {realClubs.length} Verified Clubs · Offline DB v{db.meta.version}
              </span>
              {!isOnline && (
                <span
                  data-testid="exhibition-offline-notice"
                  className="ml-2 inline-flex items-center rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 border border-amber-400/40"
                >
                  Offline Mode
                </span>
              )}
            </p>
          </div>

          <button
            type="button"
            aria-label="Open Settings"
            onClick={onOpenSettings}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-white/15 bg-[#0c1219]/85 text-slate-100 hover:bg-[#17222d] hover:border-white/30 transition-colors cursor-pointer"
          >
            <Settings className="h-5 w-5" strokeWidth={2.4} />
          </button>
        </header>

        {/* 4-Step Progress Bar */}
        <nav
          aria-label="Exhibition setup steps"
          className="grid grid-cols-4 gap-1.5 rounded-xl border border-white/15 bg-[#0b182d]/90 p-1.5"
        >
          {STEPS.map((s, idx) => {
            const isCurrent = s.id === step;
            const isDone = idx < currentStepIdx;
            return (
              <button
                key={s.id}
                type="button"
                data-testid={`step-tab-${s.id}`}
                onClick={() => setStep(s.id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer ${
                  isCurrent
                    ? 'bg-sky-400 text-[#071525] shadow-sm'
                    : isDone
                      ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                      : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                    isCurrent
                      ? 'bg-[#071525] text-sky-300'
                      : isDone
                        ? 'bg-emerald-400 text-[#052e16]'
                        : 'bg-white/12 text-slate-300'
                  }`}
                >
                  {isDone ? <Check className="h-3 w-3" strokeWidth={3} /> : s.num}
                </span>
                <span className="truncate hidden xs:inline sm:inline">{s.label}</span>
              </button>
            );
          })}
        </nav>

        {/* ================================================================= */}
        {/* STEP 1: SELECT LEAGUE (12 GLOBAL COMPETITIONS)                    */}
        {/* ================================================================= */}
        {step === 'league' && (
          <section data-testid="step-league-panel" className="flex flex-1 flex-col gap-3 pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-white">
                  1. SELECT COMPETITION
                </h2>
                <p className="text-xs text-slate-300">
                  Choose from {allLeagues.length} football pyramid divisions across 12 countries. All {realClubs.length} clubs &amp; squads work 100% offline.
                </p>
              </div>
              <button
                type="button"
                data-testid="quick-jump-lineup-btn"
                onClick={() => setStep('lineup')}
                className="flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3 py-2 text-xs font-extrabold text-emerald-200 hover:bg-emerald-500/30 transition-colors cursor-pointer"
              >
                <span>Quick Setup: {homeClub.shortName} vs {awayClub.shortName}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Tier Filter */}
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Division tier filter">
              {(
                [
                  { id: 'all', label: `All Tiers (${allLeagues.length})` },
                  { id: 1, label: 'Tier 1 · Top Flights (12)' },
                  { id: 2, label: 'Tier 2 · Second Divisions' },
                  { id: 3, label: 'Tier 3 · Third Divisions' },
                  { id: 4, label: 'Tier 4 · League Two' },
                ] as const
              ).map((t) => {
                const active = tierFilter === t.id;
                return (
                  <button
                    key={String(t.id)}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`exhibition-tier-filter-${t.id}`}
                    onClick={() => setTierFilter(t.id)}
                    className={`min-h-[34px] rounded-xl border px-3 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
                      active
                        ? 'border-sky-300 bg-sky-500/25 text-white'
                        : 'border-white/15 bg-[#0d1c34]/85 text-slate-300 hover:border-white/30'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {(
              [
                {
                  id: 'top5',
                  title: 'Top Five European Pyramids (ENG, ESP, GER, ITA, FRA)',
                  leagues: allLeagues.filter(
                    (l) =>
                      l.regionGroup === 'top5_europe' &&
                      (tierFilter === 'all' || l.tier === tierFilter)
                  ),
                },
                {
                  id: 'uefa6_10',
                  title: 'UEFA Pyramids 6–10 (POR, BEL, NED, TUR, GRE)',
                  leagues: allLeagues.filter(
                    (l) =>
                      l.regionGroup === 'uefa_6_10' &&
                      (tierFilter === 'all' || l.tier === tierFilter)
                  ),
                },
                {
                  id: 'global',
                  title: 'Global Competitions (MLS & Saudi Pyramid)',
                  leagues: allLeagues.filter(
                    (l) =>
                      l.regionGroup === 'global' &&
                      (tierFilter === 'all' || l.tier === tierFilter)
                  ),
                },
              ] as const
            )
              .filter((section) => section.leagues.length > 0)
              .map((section) => (
              <div key={section.id} className="flex flex-col gap-2">
                <div className="flex items-center justify-between border-b border-white/12 pb-1">
                  <span className="font-display text-sm sm:text-base font-extrabold tracking-widest text-sky-300 uppercase">
                    {section.title}
                  </span>
                  <span className="font-clock text-[11px] font-bold text-slate-400 tabular-nums">
                    {section.leagues.reduce((acc, lg) => acc + lg.clubCount, 0)} clubs
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {section.leagues.map((league) => {
                    const leagueClubs = clubsByLeague[league.id] ?? [];
                    const topClubs = [...leagueClubs]
                      .sort((a, b) => b.ratings.overall - a.ratings.overall)
                      .slice(0, 4);

                    return (
                      <button
                        key={league.id}
                        type="button"
                        data-testid={`league-card-${league.id}`}
                        onClick={() => handleSelectLeague(league.id)}
                        className="group relative flex flex-col justify-between overflow-hidden rounded-lg border border-white/12 bg-[#0b1219]/88 p-4 text-left hover:border-white/32 hover:bg-[#111b24]/92 transition-colors cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-400 tabular-nums">
                            <span className="font-clock tracking-wider text-slate-200">
                              {league.badgeText}
                            </span>
                            <span>
                              {league.clubCount} clubs · {league.season}
                            </span>
                          </div>

                          <h3 className="mt-2 font-display text-2xl font-extrabold tracking-wide text-white group-hover:text-amber-300 transition-colors leading-tight">
                            {league.name}
                          </h3>
                          <p className="mt-0.5 text-xs font-medium text-slate-400">
                            {league.country} · Tier {league.tier}
                            {league.isClosed ? ' · Closed League' : ''}
                            {league.id === 'mls' ? ' · East & West' : ''}
                          </p>
                        </div>

                        {/* Preview top clubs crests */}
                        <div className="mt-3.5 flex items-center justify-between border-t border-white/10 pt-3">
                          <div className="flex items-center -space-x-1.5">
                            {topClubs.map((c) => (
                              <TeamCrest
                                key={c.id}
                                team="blue"
                                visual={clubToCrestVisual(c)}
                                size={26}
                                className="h-[26px] w-[26px] rounded-full ring-2 ring-[#0b1219]"
                              />
                            ))}
                          </div>
                          <span className="flex items-center gap-1 text-xs font-semibold text-slate-200 group-hover:text-white group-hover:translate-x-0.5 transition-all">
                            Select League
                            <ChevronRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        )}

        {/* ================================================================= */}
        {/* STEP 2: SELECT YOUR CLUB                                          */}
        {/* ================================================================= */}
        {step === 'club' && (
          <section data-testid="step-club-panel" className="flex flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-white">
                  2. SELECT YOUR CLUB · {selectedLeagueMeta.name.toUpperCase()}
                </h2>
                <p className="text-xs text-slate-300">
                  {selectedLeagueMeta.clubCount} verified {selectedLeagueMeta.season} clubs ({selectedLeagueMeta.country})
                  {selectedLeagueId === 'mls' ? ' · 2026 squads with 2027 offseason decisions tracked' : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                {selectedLeagueId === 'mls' && (
                  <div
                    className="flex items-center gap-1 rounded-xl border border-white/15 bg-[#091527]/95 p-1"
                    role="group"
                    aria-label="MLS Conference filter"
                  >
                    {(['All', 'Eastern', 'Western'] as const).map((conf) => {
                      const active = mlsConferenceFilter === conf;
                      const count = conf === 'All' ? 30 : 15;
                      return (
                        <button
                          key={conf}
                          type="button"
                          data-testid={`mls-conf-${conf.toLowerCase()}`}
                          onClick={() => setMlsConferenceFilter(conf)}
                          className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-sky-400 text-[#071525]'
                              : 'text-slate-300 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {conf === 'All' ? `All (${count})` : `${conf} (${count})`}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="relative flex-1 sm:w-60 sm:flex-none">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={clubSearch}
                    onChange={(e) => setClubSearch(e.target.value)}
                    placeholder="Filter clubs or stadium..."
                    aria-label="Filter home clubs"
                    className="w-full rounded-xl border border-white/20 bg-[#091527]/95 py-2 pl-9 pr-3 text-xs font-semibold text-white placeholder-slate-400 focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {homeClubsFiltered.map((club) => {
                const isSelected = club.id === homeClub.id;
                return (
                  <button
                    key={club.id}
                    type="button"
                    data-testid={`home-club-card-${club.id}`}
                    onClick={() => handleSelectHomeClub(club)}
                    className={`group flex flex-col justify-between rounded-xl border-2 p-3 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-sky-400 bg-sky-400/15 shadow-[0_0_20px_rgba(56,189,248,0.2)]'
                        : 'border-white/14 bg-[#0d1c34]/92 hover:border-sky-400/70 hover:bg-[#122645]/95'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <TeamCrest team="blue" visual={clubToCrestVisual(club)} size={42} className="h-10 w-10 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="truncate font-display text-lg font-extrabold tracking-wide text-white leading-tight">
                            {club.name}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-semibold text-slate-300">
                          {club.conference && (
                            <span
                              className={`shrink-0 rounded px-1 py-0.2 font-clock text-[9px] font-black uppercase ${
                                club.conference === 'Eastern'
                                  ? 'bg-sky-500/25 text-sky-200'
                                  : 'bg-amber-500/25 text-amber-200'
                              }`}
                            >
                              {club.conference === 'Eastern' ? 'EAST' : 'WEST'}
                            </span>
                          )}
                          <MapPin className="h-3 w-3 shrink-0 text-sky-300/80" />
                          <span className="truncate">{club.stadium}</span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2 py-1 font-clock text-sm font-black tabular-nums ${getRatingColorClass(
                          club.ratings.overall
                        )}`}
                      >
                        {club.ratings.overall}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] font-bold tabular-nums">
                      <div className="flex items-center gap-2 text-slate-200">
                        <span>ATK {club.ratings.attack}</span>
                        <span className="text-white/25">·</span>
                        <span>MID {club.ratings.midfield}</span>
                        <span className="text-white/25">·</span>
                        <span>DEF {club.ratings.defence}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span
                          className="h-3 w-3 rounded-full border border-white/40"
                          style={{ backgroundColor: club.homeKit.jersey }}
                          title="Home kit"
                        />
                        <span
                          className="h-3 w-3 rounded-full border border-white/40"
                          style={{ backgroundColor: club.awayKit.jersey }}
                          title="Away kit"
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* STEP 3: SELECT OPPONENT (SAME OR ANY EUROPEAN LEAGUE)             */}
        {/* ================================================================= */}
        {step === 'opponent' && (
          <section data-testid="step-opponent-panel" className="flex flex-1 flex-col gap-3">
            {/* Home Club Locked Summary + Random Opponent */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/50 bg-[#0d1f3a]/95 px-3 py-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <TeamCrest team="blue" visual={clubToCrestVisual(homeClub)} size={36} className="h-9 w-9 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold tracking-widest text-sky-300 uppercase">
                    Your Club Selected
                  </div>
                  <div className="truncate font-display text-lg font-extrabold text-white leading-tight">
                    {homeClub.name} <span className="text-sky-300">({homeClub.ratings.overall})</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid="random-opponent-btn"
                onClick={handleRandomOpponent}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300/60 bg-amber-400/18 px-3 py-1.5 text-xs font-extrabold text-amber-100 hover:bg-amber-400/30 transition-colors cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5 text-amber-300" />
                <span>Random Opponent</span>
              </button>
            </div>

            {/* Cross-League Filter Tabs (All 31 Pyramid Divisions) + Search */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Opponent league filter">
                {allLeagues.map((lg) => {
                  const active = lg.id === opponentLeagueId;
                  return (
                    <button
                      key={lg.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`opponent-league-tab-${lg.id}`}
                      onClick={() => {
                        setOpponentLeagueId(lg.id);
                        setOpponentSearch('');
                        setOpponentMlsConferenceFilter('All');
                      }}
                      className={`min-h-[34px] shrink-0 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-red-400 text-[#1b080a] shadow-sm'
                          : 'bg-[#0d1c34]/90 border border-white/15 text-slate-200 hover:bg-white/12'
                      }`}
                    >
                      {`T${lg.tier} · ${lg.shortName}`}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {opponentLeagueId === 'mls' ? (
                  <div
                    className="flex items-center gap-1 rounded-xl border border-white/15 bg-[#091527]/95 p-1"
                    role="group"
                    aria-label="Opponent MLS Conference filter"
                  >
                    {(['All', 'Eastern', 'Western'] as const).map((conf) => {
                      const active = opponentMlsConferenceFilter === conf;
                      const count = conf === 'All' ? 30 : 15;
                      return (
                        <button
                          key={conf}
                          type="button"
                          data-testid={`opp-mls-conf-${conf.toLowerCase()}`}
                          onClick={() => setOpponentMlsConferenceFilter(conf)}
                          className={`min-h-[30px] rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-red-400 text-[#1b080a]'
                              : 'text-slate-300 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {conf === 'All' ? `All (${count})` : `${conf} (${count})`}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-slate-300">
                    {findLeagueById(opponentLeagueId).name} · {findLeagueById(opponentLeagueId).country} ({findLeagueById(opponentLeagueId).season})
                  </div>
                )}

                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={opponentSearch}
                    onChange={(e) => setOpponentSearch(e.target.value)}
                    placeholder="Filter opponent..."
                    aria-label="Filter opponent clubs"
                    className="w-full rounded-xl border border-white/20 bg-[#091527]/95 py-2 pl-9 pr-3 text-xs font-semibold text-white placeholder-slate-400 focus:border-red-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {opponentClubsFiltered.map((club) => {
                const isSameAsHome = club.id === homeClub.id;
                const isSelected = club.id === awayClub.id && !isSameAsHome;
                return (
                  <button
                    key={club.id}
                    type="button"
                    disabled={isSameAsHome}
                    data-testid={`opponent-club-card-${club.id}`}
                    onClick={() => handleSelectOpponentClub(club)}
                    className={`flex flex-col justify-between rounded-xl border-2 p-3 text-left transition-all ${
                      isSameAsHome
                        ? 'border-white/8 bg-[#0b1424]/55 opacity-45 cursor-not-allowed'
                        : isSelected
                          ? 'border-red-400 bg-red-400/15 cursor-pointer'
                          : 'border-white/14 bg-[#0d1c34]/92 hover:border-red-400/75 hover:bg-[#19203a]/95 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <TeamCrest team="red" visual={clubToCrestVisual(club)} size={42} className="h-10 w-10 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-display text-lg font-extrabold tracking-wide text-white leading-tight">
                          {club.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-semibold text-slate-300">
                          {club.conference && (
                            <span
                              className={`shrink-0 rounded px-1 py-0.2 font-clock text-[9px] font-black uppercase ${
                                club.conference === 'Eastern'
                                  ? 'bg-sky-500/25 text-sky-200'
                                  : 'bg-amber-500/25 text-amber-200'
                              }`}
                            >
                              {club.conference === 'Eastern' ? 'EAST' : 'WEST'}
                            </span>
                          )}
                          <span className="truncate">
                            {isSameAsHome ? 'Selected as your club' : club.stadium}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2 py-1 font-clock text-sm font-black tabular-nums ${getRatingColorClass(
                          club.ratings.overall
                        )}`}
                      >
                        {club.ratings.overall}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] font-bold tabular-nums text-slate-200">
                      <span>ATK {club.ratings.attack}</span>
                      <span className="text-white/25">·</span>
                      <span>MID {club.ratings.midfield}</span>
                      <span className="text-white/25">·</span>
                      <span>DEF {club.ratings.defence}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* STEP 4: TEAM COMPARISON, LINEUPS, FORMATIONS & START MATCH        */}
        {/* ================================================================= */}
        {step === 'lineup' && (
          <section data-testid="step-lineup-panel" className="flex flex-1 flex-col gap-2.5 pb-1">
            {/* Home vs Away Team Comparison & Kit Controls */}
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2 items-stretch rounded-2xl border border-white/18 bg-[#0d1c34]/94 p-2.5 shadow-[0_12px_28px_rgba(0,0,0,0.45)]">
              {/* HOME SUMMARY */}
              <div className="flex flex-col justify-between gap-2 rounded-xl border border-sky-400/50 bg-[#091529]/85 p-2.5">
                <div className="flex items-center gap-2.5">
                  <TeamCrest team="blue" visual={resolvedVisuals.teams.blue} size={46} className="h-11 w-11 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-extrabold tracking-widest text-sky-300 uppercase">
                      Home · You Control ·{' '}
                      <span className="whitespace-nowrap">{homeSelection?.formation ?? homeClub.defaultFormation}</span>
                    </div>
                    <div data-testid="home-club-name" className="truncate font-display text-2xl font-extrabold text-white leading-tight">
                      {homeClub.name}
                    </div>
                    <div className="truncate text-[11px] font-semibold text-slate-300">
                      {homeClub.stadium}
                    </div>
                  </div>
                  <PlayerKitPreview
                    kit={config.homeKit === 'away' ? homeClub.awayKit : homeClub.homeKit}
                    facing={1}
                    number={resolvedHomeLineup?.starters[10]?.player.shirtNumber ?? 9}
                  />
                </div>

                {/* Home Kit Picker */}
                <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="flex items-center gap-1 text-[11px] font-bold text-slate-300">
                    <Shirt className="h-3.5 w-3.5 text-sky-300" />
                    Kit
                  </span>
                  <div className="flex items-center gap-1 rounded-lg bg-black/35 p-0.5">
                    {(['home', 'away'] as const).map((variant) => {
                      const pal = variant === 'away' ? homeClub.awayKit : homeClub.homeKit;
                      const active = config.homeKit === variant;
                      return (
                        <button
                          key={variant}
                          type="button"
                          data-testid={`home-kit-${variant}`}
                          onClick={() => onChangeConfig({ ...config, homeKit: variant })}
                          className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold cursor-pointer ${
                            active ? 'bg-sky-400 text-[#071525]' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          <span className="h-2.5 w-2.5 rounded-full border border-black/40" style={{ backgroundColor: pal.jersey }} />
                          <span>{variant === 'home' ? 'Home' : 'Away'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* CENTER COMPARISON RATINGS (OVR / ATK / MID / DEF) */}
              <div className="flex flex-col justify-center gap-1.5 rounded-xl border border-white/12 bg-black/30 px-3 py-2 min-w-[210px]">
                <div className="text-center font-display text-sm font-extrabold tracking-widest text-amber-300">
                  TEAM COMPARISON
                </div>
                {(
                  [
                    { label: 'OVR', h: homeRatings.overall, a: awayRatings.overall },
                    { label: 'ATK', h: homeRatings.attack, a: awayRatings.attack },
                    { label: 'MID', h: homeRatings.midfield, a: awayRatings.midfield },
                    { label: 'DEF', h: homeRatings.defence, a: awayRatings.defence },
                  ] as const
                ).map((stat) => (
                  <div key={stat.label} className="grid grid-cols-[28px_1fr_34px_1fr_28px] items-center gap-1.5 text-xs font-bold tabular-nums">
                    <span className={`text-right font-clock ${stat.h >= stat.a ? 'text-sky-300 font-black' : 'text-slate-300'}`}>
                      {stat.h}
                    </span>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10 flex justify-end">
                      <div className="h-full rounded-full bg-sky-400" style={{ width: `${stat.h}%` }} />
                    </div>
                    <span className="text-center text-[10px] font-extrabold text-slate-400">{stat.label}</span>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-red-400" style={{ width: `${stat.a}%` }} />
                    </div>
                    <span className={`text-left font-clock ${stat.a >= stat.h ? 'text-red-300 font-black' : 'text-slate-300'}`}>
                      {stat.a}
                    </span>
                  </div>
                ))}
              </div>

              {/* AWAY SUMMARY */}
              <div className="flex flex-col justify-between gap-2 rounded-xl border border-red-400/50 bg-[#091529]/85 p-2.5">
                <div className="flex items-center gap-2.5">
                  <PlayerKitPreview
                    kit={effectiveAwayKitVariant === 'away' ? awayClub.awayKit : awayClub.homeKit}
                    facing={-1}
                    number={resolvedAwayLineup?.starters[10]?.player.shirtNumber ?? 9}
                    skinTone="#b87d56"
                    hairColor="#1f1a17"
                  />
                  <div className="min-w-0 flex-1 text-right">
                    <div className="text-[10px] font-extrabold tracking-widest text-red-300 uppercase">
                      Away · AI Opponent ·{' '}
                      <span className="whitespace-nowrap">{awaySelection?.formation ?? awayClub.defaultFormation}</span>
                    </div>
                    <div data-testid="away-club-name" className="truncate font-display text-2xl font-extrabold text-white leading-tight">
                      {awayClub.name}
                    </div>
                    <div className="truncate text-[11px] font-semibold text-slate-300">
                      {findLeagueById(awayClub.leagueId).name}
                    </div>
                  </div>
                  <TeamCrest team="red" visual={resolvedVisuals.teams.red} size={46} className="h-11 w-11 shrink-0" />
                </div>

                {/* Away Kit Picker */}
                <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="flex items-center gap-1 text-[11px] font-bold text-slate-300">
                    <Shirt className="h-3.5 w-3.5 text-red-300" />
                    Kit{resolvedVisuals.kitAutoAdjusted ? ' · Auto-adjusted' : ''}
                  </span>
                  <div className="flex items-center gap-1 rounded-lg bg-black/35 p-0.5">
                    {(['home', 'away'] as const).map((variant) => {
                      const pal = variant === 'away' ? awayClub.awayKit : awayClub.homeKit;
                      const active = effectiveAwayKitVariant === variant;
                      return (
                        <button
                          key={variant}
                          type="button"
                          data-testid={`away-kit-${variant}`}
                          onClick={() => onChangeConfig({ ...config, awayKit: variant })}
                          className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold cursor-pointer ${
                            active ? 'bg-red-400 text-[#1b080a]' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          <span className="h-2.5 w-2.5 rounded-full border border-black/40" style={{ backgroundColor: pal.jersey }} />
                          <span>{variant === 'home' ? 'Home' : 'Away'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Lineup & Formation Workspace */}
            <div className="rounded-2xl border border-white/16 bg-[#0d1c34]/94 p-3 shadow-[0_10px_24px_rgba(0,0,0,0.4)]">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 rounded-xl bg-black/35 p-1">
                  <button
                    type="button"
                    data-testid="edit-home-lineup-tab"
                    onClick={() => {
                      setEditingSide('home');
                      setSelectedPlayerId(null);
                      setSwapSourceId(null);
                    }}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                      editingSide === 'home'
                        ? 'bg-sky-400 text-[#071525]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>{homeClub.shortName} XI (You)</span>
                  </button>
                  <button
                    type="button"
                    data-testid="edit-away-lineup-tab"
                    onClick={() => {
                      setEditingSide('away');
                      setSelectedPlayerId(null);
                      setSwapSourceId(null);
                    }}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                      editingSide === 'away'
                        ? 'bg-red-400 text-[#1b080a]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5" />
                    <span>{awayClub.shortName} XI (AI)</span>
                  </button>
                </div>

                <div className="text-[11px] font-semibold text-slate-300">
                  {realClubToClubDefinition(editingSide === 'home' ? homeClub : awayClub).style} ·{' '}
                  <span className="text-sky-200">Verified 21 Nov 2026</span>
                </div>
              </div>

              {(editingSide === 'home' ? homeClub : awayClub).squadVerification
                .rosterDecisions2027Summary && (
                <div
                  data-testid="mls-2027-summary-banner"
                  className="mb-2.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-[11px] font-semibold text-amber-100"
                >
                  <strong className="text-amber-300">2026 MLS Squad · 2027 Offseason Update:</strong>{' '}
                  {(editingSide === 'home' ? homeClub : awayClub).squadVerification.rosterDecisions2027Summary}
                </div>
              )}

              {loadingSquads || !activeLineup ? (
                <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 text-slate-300">
                  <Loader2 className="h-7 w-7 animate-spin text-sky-400" />
                  <span className="text-xs font-bold">Loading club squads...</span>
                </div>
              ) : (
                <LineupPitchBoard
                  lineup={activeLineup}
                  kit={activeKit}
                  side={editingSide}
                  selectedPlayerId={selectedPlayerId}
                  swapSourceId={swapSourceId}
                  onSelectFormation={(f) => handleFormationChange(editingSide, f)}
                  onPlayerClick={handlePlayerClick}
                  onStartSwap={(id) => setSwapSourceId(id)}
                  onCancelSwap={() => setSwapSourceId(null)}
                  onAutoPickBest={() => handleAutoPickBest(editingSide)}
                  onOpenProfile={(player, effOvr, slotLabel) =>
                    setProfileModal({
                      player,
                      club: editingSide === 'home' ? homeClub : awayClub,
                      effectiveOverall: effOvr,
                      slotLabel,
                    })
                  }
                />
              )}
            </div>

            {/* Match Duration + Rules + Difficulty + START MATCH Footer (sticky on desktop, normal flow on mobile) */}
            <div className="lg:sticky lg:bottom-1 lg:z-20 grid grid-cols-1 lg:grid-cols-[0.95fr_0.9fr_1.1fr_auto] gap-2.5 items-center rounded-2xl border border-white/22 bg-[#0a172c]/96 backdrop-blur-md p-2.5 shadow-[0_-6px_24px_rgba(0,0,0,0.45),0_10px_24px_rgba(0,0,0,0.45)]">
              {/* Duration */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-bold tracking-wider text-slate-300 uppercase">
                  Match Duration
                </span>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/30 p-1">
                  {DURATION_OPTIONS.map((opt) => {
                    const active = config.halfDurationSec === opt.halfSec;
                    return (
                      <button
                        key={opt.halfSec}
                        type="button"
                        data-testid={`duration-${opt.halfSec}`}
                        onClick={() => onChangeConfig({ ...config, halfDurationSec: opt.halfSec })}
                        className={`flex min-h-[38px] flex-col items-center justify-center rounded-lg px-2 py-1 transition-colors cursor-pointer ${
                          active
                            ? 'bg-sky-400 text-[#071525] font-extrabold'
                            : 'text-slate-200 hover:bg-white/10 font-bold'
                        }`}
                      >
                        <span className="font-display text-sm sm:text-base leading-none">{opt.label}</span>
                        <span className={`text-[10px] ${active ? 'text-[#071525]/80' : 'text-slate-400'}`}>
                          {opt.sublabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Match Rules (Friendly vs Knockout Extra Time & Penalties) */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-bold tracking-wider text-slate-300 uppercase">
                  Match Rules
                </span>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/30 p-1">
                  {(
                    [
                      { id: 'friendly', label: 'FRIENDLY', sublabel: 'Draws OK' },
                      { id: 'knockout', label: 'KNOCKOUT', sublabel: 'ET & Pens' },
                    ] as const
                  ).map((opt) => {
                    const active = (config.matchRules ?? 'friendly') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`match-rules-${opt.id}`}
                        onClick={() => onChangeConfig({ ...config, matchRules: opt.id })}
                        className={`flex min-h-[38px] flex-col items-center justify-center rounded-lg px-2 py-1 transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-400 text-[#052010] font-extrabold'
                            : 'text-slate-200 hover:bg-white/10 font-bold'
                        }`}
                      >
                        <span className="font-display text-sm sm:text-base leading-none">{opt.label}</span>
                        <span className={`text-[10px] ${active ? 'text-[#052010]/80' : 'text-slate-400'}`}>
                          {opt.sublabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Difficulty */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-bold tracking-wider text-slate-300 uppercase">
                  Difficulty
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-xl bg-black/30 p-1">
                  {DIFFICULTY_OPTIONS.map((opt) => {
                    const active = normalizeCareerDifficulty(config.difficulty) === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`difficulty-${opt.id}`}
                        onClick={() =>
                          onChangeConfig({ ...config, difficulty: opt.id as DifficultyLevel })
                        }
                        className={`flex min-h-[38px] items-center justify-center rounded-lg px-2 py-1 font-display text-sm sm:text-base tracking-wider transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#facc15] text-[#111827] font-extrabold'
                            : 'text-slate-200 hover:bg-white/10 font-bold'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Primary CTA: START MATCH */}
              <button
                type="button"
                data-testid="start-match-btn"
                data-start="true"
                disabled={loadingSquads}
                onClick={handleKickoffClick}
                className="flex w-full lg:w-auto min-h-[52px] items-center justify-center gap-2 rounded-md bg-white hover:bg-slate-200 px-7 py-2.5 font-display text-2xl font-extrabold tracking-wider text-[#0b1117] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Play className="h-5 w-5 fill-[#0b1117] text-[#0b1117]" />
                <span>START MATCH</span>
              </button>
            </div>
          </section>
        )}
      </div>

      {profileModal && (
        <PlayerProfileModal
          player={profileModal.player}
          club={profileModal.club}
          effectiveOverall={profileModal.effectiveOverall}
          slotLabel={profileModal.slotLabel}
          onClose={() => setProfileModal(null)}
        />
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Calendar,
  GitBranch,
  Globe,
  History,
  Play,
  Shield,
  Star,
  Table2,
  Trophy,
  Users,
} from 'lucide-react';
import {
  UEFA_COMPETITION_META,
  UEFA_COMPETITION_ORDER,
  type UefaCompetitionId,
} from '../../data/football/uefaClubs';
import { findOfflineClubById } from '../../data/football/offlineDb';
import { clubToVisualMeta, getClubById, realClubToClubDefinition } from '../../game/clubs';
import {
  computeUefaLeaguePhaseTable,
  computeUefaTeamStatsSummary,
  getClubActiveUefaCompetition,
  getUefaStageLabel,
  type UefaCompetitionState,
  type UefaFixture,
  type UefaKnockoutTie,
  type UefaLeaguePhaseRow,
  type UefaSeasonWorldState,
} from '../../game/uefaCompetitions';
import { TeamCrest } from '../TeamCrest';

type EuroSubTabId =
  | 'overview'
  | 'table'
  | 'fixtures'
  | 'bracket'
  | 'stats'
  | 'clubs'
  | 'winners';

type FixturePhaseFilter = 'league_phase' | 'qualifying' | 'knockout';
type StatCategoryId =
  | 'scorers'
  | 'assists'
  | 'clean_sheets'
  | 'appearances'
  | 'ratings'
  | 'teams';

interface EuropeanCompetitionsViewProps {
  uefaWorld: UefaSeasonWorldState;
  userClubId: string | null;
  seasonLabel: string;
  currentWeekNumber: number;
  onPlayMatch?: () => void;
  isEuropeanMatchDayReady?: boolean;
  isRetired?: boolean;
}

const SUB_TABS: ReadonlyArray<{ id: EuroSubTabId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'table', label: 'League-Phase Table' },
  { id: 'fixtures', label: 'Fixtures & Results' },
  { id: 'bracket', label: 'Knockout Bracket' },
  { id: 'stats', label: 'Statistics' },
  { id: 'clubs', label: 'Clubs' },
  { id: 'winners', label: 'Previous Winners' },
];

const COMP_THEMES: Record<
  UefaCompetitionId,
  {
    headerBg: string;
    ringClass: string;
    activeTabClass: string;
    accentText: string;
    softPanelClass: string;
  }
> = {
  ucl: {
    headerBg: 'linear-gradient(135deg, #0b1f4b 0%, #1d4ed8 55%, #0f2a6b 100%)',
    ringClass: 'ring-blue-500/55',
    activeTabClass:
      'border-2 border-blue-300/85 bg-gradient-to-b from-[#1d4ed8] to-[#0b1f4b] text-white shadow-[0_3px_0_#071330]',
    accentText: 'text-blue-300',
    softPanelClass: 'border-blue-400/25 bg-blue-950/35',
  },
  uel: {
    headerBg: 'linear-gradient(135deg, #7c2d12 0%, #ea580c 55%, #9a3412 100%)',
    ringClass: 'ring-orange-500/55',
    activeTabClass:
      'border-2 border-orange-300/85 bg-gradient-to-b from-[#ea580c] to-[#7c2d12] text-white shadow-[0_3px_0_#431407]',
    accentText: 'text-orange-300',
    softPanelClass: 'border-orange-400/25 bg-orange-950/35',
  },
  uecl: {
    headerBg: 'linear-gradient(135deg, #064e3b 0%, #059669 55%, #047857 100%)',
    ringClass: 'ring-emerald-500/55',
    activeTabClass:
      'border-2 border-emerald-300/85 bg-gradient-to-b from-[#059669] to-[#064e3b] text-white shadow-[0_3px_0_#022c22]',
    accentText: 'text-emerald-300',
    softPanelClass: 'border-emerald-400/25 bg-emerald-950/35',
  },
};

function ClubMiniBadge({
  clubId,
  size = 24,
  highlight = false,
}: {
  clubId: string;
  size?: number;
  highlight?: boolean;
}) {
  const clubMeta = findOfflineClubById(clubId);
  const visual = useMemo(() => {
    if (clubMeta) return clubToVisualMeta(realClubToClubDefinition(clubMeta), 'home');
    return clubToVisualMeta(getClubById(clubId), 'home');
  }, [clubId, clubMeta]);
  return (
    <span className={`inline-flex items-center shrink-0 ${highlight ? 'drop-shadow' : ''}`}>
      <TeamCrest team="blue" visual={visual} size={size} />
    </span>
  );
}

function getClubLabel(clubId: string): { name: string; shortName: string; country: string } {
  const meta = findOfflineClubById(clubId);
  if (meta) return { name: meta.name, shortName: meta.shortName, country: meta.country };
  const fallback = getClubById(clubId);
  return { name: fallback.name, shortName: fallback.code, country: 'Europe' };
}

function formatQualificationZone(status: UefaLeaguePhaseRow['status']): {
  label: string;
  badgeClass: string;
  barClass: string;
} {
  switch (status) {
    case 'r16_direct':
      return {
        label: 'Round of 16',
        badgeClass: 'border-emerald-400/45 bg-emerald-500/18 text-emerald-200',
        barClass: 'bg-emerald-400',
      };
    case 'ko_po_seeded':
      return {
        label: 'KO Play-off (Seed)',
        badgeClass: 'border-sky-400/45 bg-sky-500/18 text-sky-200',
        barClass: 'bg-sky-400',
      };
    case 'ko_po_unseeded':
      return {
        label: 'KO Play-off',
        badgeClass: 'border-amber-400/45 bg-amber-500/18 text-amber-200',
        barClass: 'bg-amber-400',
      };
    default:
      return {
        label: 'Eliminated',
        badgeClass: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
        barClass: 'bg-rose-500',
      };
  }
}

function renderFixtureScore(fx: UefaFixture): string {
  if (fx.status !== 'completed') return 'vs';
  const base = `${fx.homeGoals ?? 0} – ${fx.awayGoals ?? 0}`;
  if (fx.decidedBy === 'penalties' && fx.penaltiesHome != null && fx.penaltiesAway != null) {
    return `${base} (${fx.penaltiesHome}–${fx.penaltiesAway}p)`;
  }
  if (fx.decidedBy === 'extra_time') return `${base} (AET)`;
  return base;
}

export const EuropeanCompetitionsView: React.FC<EuropeanCompetitionsViewProps> = ({
  uefaWorld,
  userClubId,
  seasonLabel,
  currentWeekNumber,
  onPlayMatch,
  isEuropeanMatchDayReady = false,
  isRetired = false,
}) => {
  const userCompId = useMemo(
    () => (userClubId ? getClubActiveUefaCompetition(uefaWorld, userClubId) : null),
    [uefaWorld, userClubId]
  );

  const [selectedCompId, setSelectedCompId] = useState<UefaCompetitionId>(
    () => userCompId ?? 'ucl'
  );
  const [subTab, setSubTab] = useState<EuroSubTabId>('overview');
  const [fixturePhase, setFixturePhase] = useState<FixturePhaseFilter>('league_phase');
  const [selectedMatchday, setSelectedMatchday] = useState<number>(1);
  const [onlyMyClub, setOnlyMyClub] = useState<boolean>(false);
  const [statCategory, setStatCategory] = useState<StatCategoryId>('scorers');

  const comp: UefaCompetitionState = uefaWorld.competitions[selectedCompId];
  const meta = UEFA_COMPETITION_META[selectedCompId];
  const theme = COMP_THEMES[selectedCompId];

  const leaguePhaseTable = useMemo(
    () => computeUefaLeaguePhaseTable(comp, userClubId),
    [comp, userClubId]
  );
  const teamStats = useMemo(() => computeUefaTeamStatsSummary(comp), [comp]);

  const qualByClubId = useMemo(() => {
    const map = new Map<string, (typeof comp.qualificationRecords)[number]>();
    for (const q of comp.qualificationRecords) {
      map.set(q.clubId, q);
    }
    return map;
  }, [comp.qualificationRecords]);

  const currentSeasonEps = useMemo(() => {
    const snap =
      uefaWorld.qualificationHistory.find((q) => q.seasonLabel === seasonLabel) ??
      uefaWorld.qualificationHistory[0];
    return snap?.epsAssociations ?? ['ENG', 'ESP'];
  }, [seasonLabel, uefaWorld.qualificationHistory]);

  const compWinnersHistory = useMemo(
    () => uefaWorld.historicalWinners.filter((w) => w.competitionId === selectedCompId),
    [uefaWorld.historicalWinners, selectedCompId]
  );

  const lpCompletedMatches = useMemo(
    () => comp.leaguePhaseFixtures.filter((f) => f.status === 'completed').length,
    [comp.leaguePhaseFixtures]
  );
  const lpTotalMatches = comp.leaguePhaseFixtures.length;

  const userClubInThisComp = Boolean(
    userClubId && comp.leaguePhaseClubIds.includes(userClubId)
  );
  const userClubRow = useMemo(
    () => (userClubId ? leaguePhaseTable.find((r) => r.clubId === userClubId) ?? null : null),
    [leaguePhaseTable, userClubId]
  );
  const userNextEuroFixture = useMemo(() => {
    if (!userClubId) return null;
    const all = [...comp.leaguePhaseFixtures, ...comp.knockoutFixtures]
      .filter(
        (f) =>
          f.status === 'scheduled' &&
          (f.homeClubId === userClubId || f.awayClubId === userClubId)
      )
      .sort((a, b) => a.weekNumber - b.weekNumber);
    return all[0] ?? null;
  }, [comp.knockoutFixtures, comp.leaguePhaseFixtures, userClubId]);

  const maxMatchdays = meta.leaguePhaseMatchesPerClub;
  const effectiveMatchday = Math.min(maxMatchdays, Math.max(1, selectedMatchday));

  const displayedFixtures = useMemo(() => {
    let base: UefaFixture[];
    if (fixturePhase === 'league_phase') {
      base =
        onlyMyClub && userClubId
          ? comp.leaguePhaseFixtures.filter(
              (f) => f.homeClubId === userClubId || f.awayClubId === userClubId
            )
          : comp.leaguePhaseFixtures.filter((f) => f.matchday === effectiveMatchday);
    } else if (fixturePhase === 'qualifying') {
      base = comp.qualifyingFixtures;
      if (onlyMyClub && userClubId) {
        base = base.filter((f) => f.homeClubId === userClubId || f.awayClubId === userClubId);
      }
    } else {
      base = comp.knockoutFixtures;
      if (onlyMyClub && userClubId) {
        base = base.filter((f) => f.homeClubId === userClubId || f.awayClubId === userClubId);
      }
    }
    return [...base].sort(
      (a, b) => a.weekNumber - b.weekNumber || a.fixtureId.localeCompare(b.fixtureId)
    );
  }, [
    comp.knockoutFixtures,
    comp.leaguePhaseFixtures,
    comp.qualifyingFixtures,
    effectiveMatchday,
    fixturePhase,
    onlyMyClub,
    userClubId,
  ]);

  const knockoutRounds = useMemo(() => {
    const stages: Array<{ id: UefaKnockoutTie['stage']; title: string }> = [
      { id: 'ko_playoff', title: 'Knockout Phase Play-offs' },
      { id: 'r16', title: 'Round of 16' },
      { id: 'qf', title: 'Quarter-finals' },
      { id: 'sf', title: 'Semi-finals' },
      { id: 'final', title: 'Final (Neutral Venue)' },
    ];
    return stages.map((st) => ({
      ...st,
      ties: comp.knockoutTies.filter((t) => t.stage === st.id),
      finalFixture:
        st.id === 'final'
          ? comp.knockoutFixtures.find((f) => f.stage === 'final') ?? null
          : null,
    }));
  }, [comp.knockoutFixtures, comp.knockoutTies]);

  const playerLeaderboard = useMemo(() => {
    const list = Object.values(comp.playerStats);
    if (statCategory === 'scorers') {
      return [...list]
        .filter((p) => p.goals > 0)
        .sort((a, b) => b.goals - a.goals || b.assists - a.assists || b.averageRating - a.averageRating)
        .slice(0, 20);
    }
    if (statCategory === 'assists') {
      return [...list]
        .filter((p) => p.assists > 0)
        .sort((a, b) => b.assists - a.assists || b.goals - a.goals || b.averageRating - a.averageRating)
        .slice(0, 20);
    }
    if (statCategory === 'clean_sheets') {
      return [...list]
        .filter((p) => p.cleanSheets > 0)
        .sort((a, b) => b.cleanSheets - a.cleanSheets || b.averageRating - a.averageRating)
        .slice(0, 20);
    }
    if (statCategory === 'appearances') {
      return [...list]
        .filter((p) => p.appearances > 0)
        .sort((a, b) => b.appearances - a.appearances || b.averageRating - a.averageRating)
        .slice(0, 20);
    }
    return [...list]
      .filter((p) => p.appearances >= 2)
      .sort((a, b) => b.averageRating - a.averageRating || b.goals - a.goals)
      .slice(0, 20);
  }, [comp.playerStats, statCategory]);

  const recentCompletedResults = useMemo(() => {
    return [...comp.knockoutFixtures, ...comp.leaguePhaseFixtures]
      .filter((f) => f.status === 'completed')
      .sort((a, b) => b.weekNumber - a.weekNumber)
      .slice(0, 6);
  }, [comp.knockoutFixtures, comp.leaguePhaseFixtures]);

  return (
    <section
      data-testid="pc-european-section"
      className={`overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34]/96 shadow-[0_18px_44px_rgba(4,12,28,0.68)] ring-2 ${theme.ringClass}`}
    >
      {/* Competition Selector Strip (UCL Dark Blue / UEL Orange / UECL Green) */}
      <div className="bg-[#081326] border-b border-white/15 px-3 py-3 sm:px-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {UEFA_COMPETITION_ORDER.map((cid) => {
            const cMeta = UEFA_COMPETITION_META[cid];
            const cTheme = COMP_THEMES[cid];
            const isSelected = selectedCompId === cid;
            const isUserHere = userCompId === cid;
            const cState = uefaWorld.competitions[cid];
            return (
              <button
                key={cid}
                type="button"
                data-testid={`uefa-comp-btn-${cid}`}
                onClick={() => {
                  setSelectedCompId(cid);
                  setSelectedMatchday(1);
                }}
                style={isSelected ? { background: cTheme.headerBg } : undefined}
                className={`relative flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-2 border-white/80 text-white shadow-[0_6px_18px_rgba(0,0,0,0.45)]'
                    : 'border border-white/15 bg-[#0e1e38]/90 text-slate-300 hover:border-white/35 hover:text-white'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Trophy className="h-4 w-4 shrink-0 text-amber-300" />
                    <span className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wider truncate">
                      {cMeta.name}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] font-bold opacity-85 truncate">
                    36 Clubs · {cMeta.leaguePhaseMatchesPerClub} LP Matches ·{' '}
                    {getUefaStageLabel(cState.currentStage)}
                  </p>
                </div>
                {isUserHere && (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-amber-300/70 bg-amber-400/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-200">
                    <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                    YOUR CLUB
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Branded Competition Header Banner */}
      <div
        className="px-4 py-4 sm:px-6 flex flex-wrap items-center justify-between gap-3"
        style={{
          background: theme.headerBg,
          borderBottom: '2px solid rgba(255, 255, 255, 0.16)',
        }}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-white/50 bg-black/25 shadow-inner shrink-0">
            <Trophy className="h-6 w-6 text-amber-300" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-black/30 px-2 py-0.5 font-clock text-[10px] font-black uppercase tracking-widest text-amber-200">
                {meta.code} · {seasonLabel}
              </span>
              <span className="rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                {getUefaStageLabel(comp.currentStage)}
              </span>
            </div>
            <h2
              className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-white leading-none"
              style={{ textShadow: '0 2px 6px rgba(0,0,0,0.45)' }}
            >
              {meta.name}
            </h2>
            <p className="mt-1 text-xs font-bold text-white/85">
              {meta.tagline} · Final Venue: {comp.finalVenue}
            </p>
          </div>
        </div>

        {comp.championClubId ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-amber-300/65 bg-black/35 px-3.5 py-2">
            <ClubMiniBadge clubId={comp.championClubId} size={30} highlight />
            <div>
              <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                {seasonLabel} Champion
              </div>
              <div className="font-display text-base font-extrabold text-white">
                {comp.championName ?? getClubLabel(comp.championClubId).name}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/25 bg-black/25 px-3.5 py-2 text-right">
            <div className="text-[10px] font-black uppercase tracking-widest text-white/75">
              League Phase Progress
            </div>
            <div className="font-clock text-base font-black text-white tabular-nums">
              {lpCompletedMatches} / {lpTotalMatches} Matches
            </div>
          </div>
        )}
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/15 bg-[#091529] px-3 py-2 sm:px-5">
        {SUB_TABS.map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              data-testid={`uefa-subtab-${t.id}`}
              onClick={() => setSubTab(t.id)}
              className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer ${
                active
                  ? theme.activeTabClass
                  : 'border border-white/10 bg-[#0d1c34] text-slate-300 hover:bg-[#162d52] hover:text-white'
              }`}
            >
              {t.id === 'overview' && <Globe className="h-3.5 w-3.5" />}
              {t.id === 'table' && <Table2 className="h-3.5 w-3.5" />}
              {t.id === 'fixtures' && <Calendar className="h-3.5 w-3.5" />}
              {t.id === 'bracket' && <GitBranch className="h-3.5 w-3.5" />}
              {t.id === 'stats' && <BarChart3 className="h-3.5 w-3.5" />}
              {t.id === 'clubs' && <Users className="h-3.5 w-3.5" />}
              {t.id === 'winners' && <History className="h-3.5 w-3.5" />}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="p-3 sm:p-5 space-y-4">
        {/* ================= 1. OVERVIEW ================= */}
        {subTab === 'overview' && (
          <div className="space-y-4">
            {/* User Club Status Banner */}
            {userClubId && (
              <div className={`rounded-2xl border p-4 ${theme.softPanelClass}`}>
                {userClubInThisComp && userClubRow ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <ClubMiniBadge clubId={userClubId} size={38} highlight />
                      <div>
                        <div className="text-[11px] font-black uppercase tracking-widest text-amber-300">
                          Your Club in {meta.code}
                        </div>
                        <div className="font-display text-lg sm:text-xl font-extrabold text-white">
                          {getClubLabel(userClubId).name} — #{userClubRow.position} ({userClubRow.points} pts)
                        </div>
                        <p className="text-xs font-bold text-slate-300">
                          {userClubRow.played}P · {userClubRow.won}W {userClubRow.drawn}D {userClubRow.lost}L · GD{' '}
                          {userClubRow.gd >= 0 ? `+${userClubRow.gd}` : userClubRow.gd} · Zone:{' '}
                          {formatQualificationZone(userClubRow.status).label}
                        </p>
                      </div>
                    </div>

                    {userNextEuroFixture && (
                      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/15 bg-[#091529]/90 px-3.5 py-2.5">
                        <div>
                          <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                            Next {meta.code} Match · Week {userNextEuroFixture.weekNumber} (
                            {userNextEuroFixture.matchday > 0
                              ? `MD ${userNextEuroFixture.matchday}`
                              : getUefaStageLabel(userNextEuroFixture.stage)}
                            )
                          </div>
                          <div className="text-sm font-extrabold text-white">
                            {getClubLabel(userNextEuroFixture.homeClubId).shortName} vs{' '}
                            {getClubLabel(userNextEuroFixture.awayClubId).shortName}
                          </div>
                        </div>
                        {isEuropeanMatchDayReady &&
                          !isRetired &&
                          onPlayMatch &&
                          userNextEuroFixture.weekNumber === currentWeekNumber && (
                            <button
                              type="button"
                              onClick={onPlayMatch}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-amber-300 bg-gradient-to-b from-amber-400 to-amber-600 px-3.5 py-1.5 font-display text-sm font-extrabold uppercase tracking-wider text-slate-950 shadow cursor-pointer hover:brightness-110"
                            >
                              <Play className="h-4 w-4 fill-slate-950" />
                              Play Match
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <ClubMiniBadge clubId={userClubId} size={30} />
                      <p className="text-xs sm:text-sm font-bold text-slate-200">
                        {getClubLabel(userClubId).name} is not competing in the {seasonLabel} {meta.name}.
                        {userCompId
                          ? ` Currently competing in ${UEFA_COMPETITION_META[userCompId].name}.`
                          : ' Finish in European qualification places or win the domestic cup to qualify next season.'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Format & Competition Snapshot Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-white/15 bg-[#091529] p-4">
                <div className={`text-[11px] font-black uppercase tracking-widest ${theme.accentText}`}>
                  Official 36-Club Format
                </div>
                <p className="mt-1.5 text-xs font-semibold text-slate-300 leading-relaxed">
                  36 clubs compete in one overall League Phase table. Each club plays{' '}
                  <strong className="text-white">
                    {meta.leaguePhaseMatchesPerClub} different opponents ({meta.leaguePhaseHomeMatches}H /{' '}
                    {meta.leaguePhaseAwayMatches}A)
                  </strong>
                  . Top 8 advance directly to Round of 16; 9th–24th enter Knockout Play-offs; 25th–36th are eliminated outright.
                </p>
              </div>

              <div className="rounded-2xl border border-white/15 bg-[#091529] p-4">
                <div className={`text-[11px] font-black uppercase tracking-widest ${theme.accentText}`}>
                  Season Awards & Venue
                </div>
                <div className="mt-1.5 space-y-1.5 text-xs font-semibold text-slate-300">
                  <div>
                    <span className="text-slate-400">Final Venue:</span>{' '}
                    <span className="text-white font-bold">{comp.finalVenue}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Qualifying Ties Played:</span>{' '}
                    <span className="text-white font-bold">{comp.qualifyingTies.length} ties</span>
                  </div>
                  <div>
                    <span className="text-slate-400">EPS Associations:</span>{' '}
                    <span className="text-amber-300 font-bold">
                      {currentSeasonEps.join(' & ')}
                    </span>
                  </div>
                  {comp.awards && (
                    <div>
                      <span className="text-slate-400">Golden Boot:</span>{' '}
                      <span className="text-amber-300 font-bold">
                        {comp.awards.goldenBootPlayerName} ({comp.awards.goldenBootGoals}G)
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-white/15 bg-[#091529] p-4">
                <div className={`text-[11px] font-black uppercase tracking-widest ${theme.accentText}`}>
                  Latest Winners
                </div>
                <div className="mt-2 space-y-1.5">
                  {compWinnersHistory.slice(0, 3).map((w) => (
                    <div
                      key={`${w.competitionId}-${w.seasonLabel}`}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ClubMiniBadge clubId={w.winnerClubId} size={18} />
                        <span className="font-bold text-white truncate">{w.winnerName}</span>
                      </div>
                      <span className="font-clock text-[11px] font-bold text-slate-400 shrink-0">
                        {w.seasonLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Top 8 Preview + Recent Results */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-white/15 bg-[#091529] p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-base font-extrabold uppercase tracking-wider text-white">
                    Top 8 — Automatic Round of 16
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSubTab('table')}
                    className={`text-xs font-extrabold uppercase tracking-wider ${theme.accentText} hover:underline cursor-pointer`}
                  >
                    Full 36-Club Table →
                  </button>
                </div>
                <div className="space-y-1.5">
                  {leaguePhaseTable.slice(0, 8).map((row) => {
                    const isUser = row.clubId === userClubId;
                    return (
                      <div
                        key={row.clubId}
                        className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs ${
                          isUser
                            ? 'border border-amber-400/55 bg-amber-500/15'
                            : 'bg-[#0e1e38]/75'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 text-center font-clock font-black text-emerald-300">
                            {row.position}
                          </span>
                          <ClubMiniBadge clubId={row.clubId} size={20} />
                          <span className="font-bold text-white truncate">{row.clubName}</span>
                        </div>
                        <div className="flex items-center gap-3 font-clock tabular-nums shrink-0">
                          <span className="text-slate-400">{row.played}P</span>
                          <span className="text-slate-300 w-8 text-right">
                            {row.gd >= 0 ? `+${row.gd}` : row.gd}
                          </span>
                          <span className="font-black text-white w-7 text-right">{row.points}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-white/15 bg-[#091529] p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-base font-extrabold uppercase tracking-wider text-white">
                    Recent {meta.code} Results
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSubTab('fixtures')}
                    className={`text-xs font-extrabold uppercase tracking-wider ${theme.accentText} hover:underline cursor-pointer`}
                  >
                    All Fixtures →
                  </button>
                </div>
                {recentCompletedResults.length === 0 ? (
                  <p className="text-xs font-semibold text-slate-400 py-6 text-center">
                    League Phase kicks off in Week 5. Qualifying rounds have been completed and all 36 clubs are set.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {recentCompletedResults.map((fx) => {
                      const h = getClubLabel(fx.homeClubId);
                      const a = getClubLabel(fx.awayClubId);
                      return (
                        <div
                          key={fx.fixtureId}
                          className="flex items-center justify-between gap-2 rounded-xl bg-[#0e1e38]/75 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-1.5 flex-1 justify-end min-w-0">
                            <span className="font-bold text-white truncate">{h.shortName}</span>
                            <ClubMiniBadge clubId={fx.homeClubId} size={18} />
                          </div>
                          <span className="rounded-lg bg-black/40 px-2.5 py-0.5 font-clock font-black text-amber-200 shrink-0 tabular-nums">
                            {renderFixtureScore(fx)}
                          </span>
                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                            <ClubMiniBadge clubId={fx.awayClubId} size={18} />
                            <span className="font-bold text-white truncate">{a.shortName}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= 2. LEAGUE-PHASE TABLE (36 CLUBS) ================= */}
        {subTab === 'table' && (
          <div className="space-y-3">
            {/* Zone Legend */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-emerald-200">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                1–8 Round of 16
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-sky-200">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                9–16 KO Play-off (Seeded)
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-amber-200">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                17–24 KO Play-off (Unseeded)
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-rose-200">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                25–36 Eliminated (No Drop-Down)
              </span>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-white/15 bg-[#091529]">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-white/15 bg-[#0e1e38] text-[10px] font-black uppercase tracking-widest text-slate-300">
                  <tr>
                    <th className="py-2.5 pl-3 pr-2 w-10">#</th>
                    <th className="py-2.5 px-2">Club</th>
                    <th className="py-2.5 px-2 text-center">P</th>
                    <th className="py-2.5 px-2 text-center">W</th>
                    <th className="py-2.5 px-2 text-center">D</th>
                    <th className="py-2.5 px-2 text-center">L</th>
                    <th className="py-2.5 px-2 text-center">GF</th>
                    <th className="py-2.5 px-2 text-center">GA</th>
                    <th className="py-2.5 px-2 text-center">GD</th>
                    <th className="py-2.5 px-2 text-center">Pts</th>
                    <th className="py-2.5 px-2 text-center">Form</th>
                    <th className="py-2.5 pl-2 pr-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {leaguePhaseTable.map((row) => {
                    const zone = formatQualificationZone(row.status);
                    const isUser = row.clubId === userClubId;
                    const dividerClass =
                      row.position === 8 || row.position === 16 || row.position === 24
                        ? 'border-b-2 border-white/30'
                        : '';
                    return (
                      <tr
                        key={row.clubId}
                        className={`${dividerClass} ${
                          isUser ? 'bg-amber-500/18' : 'hover:bg-white/5'
                        }`}
                      >
                        <td className="py-2 pl-3 pr-2 font-clock font-black tabular-nums">
                          <div className="flex items-center gap-1.5">
                            <span className={`h-4 w-1 rounded-full ${zone.barClass}`} />
                            <span className="text-white">{row.position}</span>
                          </div>
                        </td>
                        <td className="py-2 px-2">
                          <div className="flex items-center gap-2">
                            <ClubMiniBadge clubId={row.clubId} size={22} highlight={isUser} />
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate flex items-center gap-1">
                                <span>{row.clubName}</span>
                                {isUser && (
                                  <Star className="h-3 w-3 fill-amber-300 text-amber-300 shrink-0" />
                                )}
                              </div>
                              <div className="text-[10px] font-semibold text-slate-400">
                                {row.country}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2 px-2 text-center font-clock text-slate-300 tabular-nums">
                          {row.played}
                        </td>
                        <td className="py-2 px-2 text-center font-clock text-slate-300 tabular-nums">
                          {row.won}
                        </td>
                        <td className="py-2 px-2 text-center font-clock text-slate-300 tabular-nums">
                          {row.drawn}
                        </td>
                        <td className="py-2 px-2 text-center font-clock text-slate-300 tabular-nums">
                          {row.lost}
                        </td>
                        <td className="py-2 px-2 text-center font-clock text-slate-300 tabular-nums">
                          {row.gf}
                        </td>
                        <td className="py-2 px-2 text-center font-clock text-slate-300 tabular-nums">
                          {row.ga}
                        </td>
                        <td className="py-2 px-2 text-center font-clock font-bold text-slate-200 tabular-nums">
                          {row.gd >= 0 ? `+${row.gd}` : row.gd}
                        </td>
                        <td className="py-2 px-2 text-center font-clock text-sm font-black text-white tabular-nums">
                          {row.points}
                        </td>
                        <td className="py-2 px-2">
                          <div className="flex items-center justify-center gap-1">
                            {row.recentForm.length === 0 ? (
                              <span className="text-[10px] text-slate-500">—</span>
                            ) : (
                              row.recentForm.map((res, idx) => (
                                <span
                                  key={idx}
                                  className={`inline-flex h-4 w-4 items-center justify-center rounded text-[9px] font-black ${
                                    res === 'W'
                                      ? 'bg-emerald-500/30 text-emerald-200'
                                      : res === 'D'
                                        ? 'bg-slate-500/35 text-slate-200'
                                        : 'bg-rose-500/30 text-rose-200'
                                  }`}
                                >
                                  {res}
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="py-2 pl-2 pr-3 text-right">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${zone.badgeClass}`}
                          >
                            {zone.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="text-[11px] font-semibold text-slate-400 px-1">
              Official UEFA League-Phase Tie-Breakers: Points → Goal Difference → Goals Scored → Away Goals Scored → Wins → Away Wins → Club Coefficient.
            </p>
          </div>
        )}

        {/* ================= 3. FIXTURES & RESULTS ================= */}
        {subTab === 'fixtures' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#091529] p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'league_phase', label: 'League Phase' },
                    { id: 'knockout', label: 'Knockout Rounds' },
                    { id: 'qualifying', label: 'Qualifying Rounds' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setFixturePhase(p.id)}
                    className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                      fixturePhase === p.id
                        ? theme.activeTabClass
                        : 'border border-white/15 bg-[#0e1e38] text-slate-300 hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {userClubInThisComp && (
                  <button
                    type="button"
                    onClick={() => setOnlyMyClub((prev) => !prev)}
                    className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                      onlyMyClub
                        ? 'border-amber-300 bg-amber-500/20 text-amber-200'
                        : 'border-white/15 bg-[#0e1e38] text-slate-300 hover:text-white'
                    }`}
                  >
                    {onlyMyClub ? 'Showing My Club' : 'My Club Only'}
                  </button>
                )}

                {fixturePhase === 'league_phase' && !onlyMyClub && (
                  <div className="flex items-center gap-1 overflow-x-auto">
                    {Array.from({ length: maxMatchdays }, (_, i) => i + 1).map((md) => (
                      <button
                        key={md}
                        type="button"
                        onClick={() => setSelectedMatchday(md)}
                        className={`min-h-[34px] min-w-[38px] rounded-lg px-2 py-1 font-clock text-xs font-black cursor-pointer ${
                          effectiveMatchday === md
                            ? 'bg-white text-slate-950'
                            : 'bg-[#0e1e38] text-slate-300 hover:bg-[#173058]'
                        }`}
                      >
                        MD{md}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {displayedFixtures.length === 0 ? (
              <div className="rounded-2xl border border-white/15 bg-[#091529] p-8 text-center text-xs font-bold text-slate-400">
                {fixturePhase === 'knockout'
                  ? 'Knockout fixtures will be drawn automatically once the League Phase concludes.'
                  : 'No fixtures found for this filter.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {displayedFixtures.map((fx) => {
                  const h = getClubLabel(fx.homeClubId);
                  const a = getClubLabel(fx.awayClubId);
                  const involvesUser = Boolean(
                    userClubId && (fx.homeClubId === userClubId || fx.awayClubId === userClubId)
                  );
                  return (
                    <div
                      key={fx.fixtureId}
                      className={`rounded-2xl border p-3 ${
                        involvesUser
                          ? 'border-amber-400/60 bg-amber-500/12'
                          : 'border-white/12 bg-[#091529]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                        <span>
                          {getUefaStageLabel(fx.stage, fx.matchday > 0 ? fx.matchday : undefined)}
                          {fx.leg ? ` · Leg ${fx.leg}` : ''}
                          {fx.path ? ` · ${fx.path} path` : ''}
                        </span>
                        <span className="font-clock">
                          {fx.neutralVenue ?? `Week ${fx.weekNumber}`}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 justify-end min-w-0 text-right">
                          <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                            {h.name}
                          </span>
                          <ClubMiniBadge clubId={fx.homeClubId} size={24} />
                        </div>

                        <div
                          className={`rounded-xl px-3 py-1 font-clock text-xs sm:text-sm font-black shrink-0 tabular-nums ${
                            fx.status === 'completed'
                              ? 'bg-black/45 text-amber-200 border border-white/15'
                              : 'bg-[#122645] text-slate-300'
                          }`}
                        >
                          {renderFixtureScore(fx)}
                        </div>

                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <ClubMiniBadge clubId={fx.awayClubId} size={24} />
                          <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                            {a.name}
                          </span>
                        </div>
                      </div>

                      {fx.status === 'completed' && fx.events.length > 0 && (
                        <div className="mt-2 border-t border-white/10 pt-1.5 text-[10px] font-semibold text-slate-400 truncate">
                          Goals:{' '}
                          {fx.events
                            .slice(0, 4)
                            .map((ev) => `${ev.scorerName} ${ev.minute}'`)
                            .join(', ')}
                          {fx.events.length > 4 ? ` +${fx.events.length - 4}` : ''}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= 4. KNOCKOUT BRACKET ================= */}
        {subTab === 'bracket' && (
          <div className="space-y-4">
            {comp.knockoutTies.length === 0 ? (
              <div className="rounded-2xl border border-white/15 bg-[#091529] p-8 text-center space-y-2">
                <GitBranch className="h-8 w-8 mx-auto text-slate-400" />
                <div className="font-display text-lg font-extrabold text-white">
                  Knockout Stage Pending League Phase Completion
                </div>
                <p className="text-xs font-semibold text-slate-400 max-w-lg mx-auto">
                  Positions 1–8 advance straight to the Round of 16, while 9th–16th (seeded) face 17th–24th (unseeded) in the two-legged Knockout Phase Play-offs. Positions 25th–36th are eliminated outright.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {knockoutRounds.map((round) => {
                  if (round.id !== 'final' && round.ties.length === 0) return null;
                  if (round.id === 'final' && round.ties.length === 0 && !round.finalFixture) return null;
                  return (
                    <div key={round.id} className="space-y-2.5">
                      <div className="flex items-center justify-between border-b border-white/15 pb-1.5">
                        <h3 className={`font-display text-lg font-extrabold uppercase tracking-wider ${theme.accentText}`}>
                          {round.title}
                        </h3>
                        <span className="text-[11px] font-bold text-slate-400">
                          {round.id === 'final' ? comp.finalVenue : `${round.ties.length} Two-Legged Ties`}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {round.ties.map((tie) => {
                          const cA = getClubLabel(tie.seededClubId);
                          const cB = getClubLabel(tie.unseededClubId);
                          const aWon = tie.winnerClubId === tie.seededClubId;
                          const bWon = tie.winnerClubId === tie.unseededClubId;
                          const isUserTie = Boolean(
                            userClubId &&
                              (tie.seededClubId === userClubId || tie.unseededClubId === userClubId)
                          );
                          return (
                            <div
                              key={tie.tieId}
                              className={`rounded-2xl border p-3.5 ${
                                round.id === 'final'
                                  ? 'border-amber-300/75 bg-gradient-to-br from-amber-500/15 to-[#091529] md:col-span-2'
                                  : isUserTie
                                    ? 'border-amber-400/60 bg-amber-500/12'
                                    : 'border-white/15 bg-[#091529]'
                              }`}
                            >
                              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">
                                <span>
                                  {round.id === 'final'
                                    ? `FINAL · ${tie.neutralVenue ?? comp.finalVenue}`
                                    : tie.leg2FixtureId
                                      ? 'Two-Legged Tie (Aggregate)'
                                      : 'Single Match'}
                                </span>
                                {tie.decidedBy === 'penalties' && (
                                  <span className="text-amber-300">
                                    Pens {tie.penaltiesScore ?? ''}
                                  </span>
                                )}
                                {tie.decidedBy === 'extra_time' && (
                                  <span className="text-amber-300">After Extra Time</span>
                                )}
                              </div>

                              <div className="space-y-1.5">
                                <div
                                  className={`flex items-center justify-between rounded-xl px-3 py-2 ${
                                    aWon
                                      ? 'bg-emerald-500/18 border border-emerald-400/45'
                                      : 'bg-[#0e1e38]/80'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <ClubMiniBadge clubId={tie.seededClubId} size={22} />
                                    <span
                                      className={`text-xs sm:text-sm font-extrabold truncate ${
                                        aWon ? 'text-emerald-200' : 'text-white'
                                      }`}
                                    >
                                      {cA.name}
                                    </span>
                                  </div>
                                  <span className="font-clock text-sm font-black text-white tabular-nums">
                                    {tie.aggregateSeeded}
                                  </span>
                                </div>

                                <div
                                  className={`flex items-center justify-between rounded-xl px-3 py-2 ${
                                    bWon
                                      ? 'bg-emerald-500/18 border border-emerald-400/45'
                                      : 'bg-[#0e1e38]/80'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <ClubMiniBadge clubId={tie.unseededClubId} size={22} />
                                    <span
                                      className={`text-xs sm:text-sm font-extrabold truncate ${
                                        bWon ? 'text-emerald-200' : 'text-white'
                                      }`}
                                    >
                                      {cB.name}
                                    </span>
                                  </div>
                                  <span className="font-clock text-sm font-black text-white tabular-nums">
                                    {tie.aggregateUnseeded}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= 5. STATISTICS ================= */}
        {subTab === 'stats' && (
          <div className="space-y-4">
            {/* Competition Awards Banner if decided */}
            {comp.awards && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-amber-400/45 bg-amber-500/12 p-4 flex items-center gap-3">
                  <Award className="h-8 w-8 text-amber-300 shrink-0" />
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                      {meta.code} Golden Boot
                    </div>
                    <div className="font-display text-lg font-extrabold text-white">
                      {comp.awards.goldenBootPlayerName}
                    </div>
                    <div className="text-xs font-bold text-slate-300">
                      {comp.awards.goldenBootClubName} · {comp.awards.goldenBootGoals} Goals
                    </div>
                  </div>
                </div>
                <div className="rounded-2xl border border-sky-400/45 bg-sky-500/12 p-4 flex items-center gap-3">
                  <Star className="h-8 w-8 text-sky-300 shrink-0" />
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-widest text-sky-300">
                      Player of the Tournament
                    </div>
                    <div className="font-display text-lg font-extrabold text-white">
                      {comp.awards.bestPlayerName}
                    </div>
                    <div className="text-xs font-bold text-slate-300">
                      {comp.awards.bestPlayerClubName} · Avg Rating{' '}
                      {comp.awards.bestPlayerRating.toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'scorers', label: 'Top Scorers' },
                  { id: 'assists', label: 'Assists' },
                  { id: 'clean_sheets', label: 'Clean Sheets' },
                  { id: 'appearances', label: 'Appearances' },
                  { id: 'ratings', label: 'Avg Rating' },
                  { id: 'teams', label: 'Team Stats' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setStatCategory(cat.id)}
                  className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                    statCategory === cat.id
                      ? theme.activeTabClass
                      : 'border border-white/15 bg-[#091529] text-slate-300 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {statCategory === 'teams' ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    title: 'Most Wins',
                    rows: [...teamStats].sort((a, b) => b.won - a.won || b.gf - a.gf).slice(0, 8),
                    metric: (r: (typeof teamStats)[number]) => `${r.won}W`,
                  },
                  {
                    title: 'Best Attack (Goals For)',
                    rows: [...teamStats].sort((a, b) => b.gf - a.gf || b.won - a.won).slice(0, 8),
                    metric: (r: (typeof teamStats)[number]) => `${r.gf} GF`,
                  },
                  {
                    title: 'Best Defence (Fewest Conceded)',
                    rows: [...teamStats]
                      .filter((r) => r.played > 0)
                      .sort((a, b) => a.ga - b.ga || b.won - a.won)
                      .slice(0, 8),
                    metric: (r: (typeof teamStats)[number]) => `${r.ga} GA`,
                  },
                ].map((box) => (
                  <div
                    key={box.title}
                    className="rounded-2xl border border-white/15 bg-[#091529] p-3.5"
                  >
                    <h4 className={`font-display text-sm font-extrabold uppercase tracking-wider mb-2.5 ${theme.accentText}`}>
                      {box.title}
                    </h4>
                    {box.rows.length === 0 ? (
                      <p className="text-xs text-slate-400">Matches have not kicked off yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {box.rows.map((r, i) => (
                          <div
                            key={r.clubId}
                            className="flex items-center justify-between gap-2 rounded-lg bg-[#0e1e38]/80 px-2.5 py-1.5 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-4 font-clock font-black text-slate-400">
                                {i + 1}
                              </span>
                              <ClubMiniBadge clubId={r.clubId} size={18} />
                              <span className="font-bold text-white truncate">
                                {getClubLabel(r.clubId).shortName}
                              </span>
                            </div>
                            <span className="font-clock font-black text-amber-200 shrink-0 tabular-nums">
                              {box.metric(r)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : playerLeaderboard.length === 0 ? (
              <div className="rounded-2xl border border-white/15 bg-[#091529] p-8 text-center text-xs font-bold text-slate-400">
                No {meta.code} player statistics recorded yet. Statistics populate automatically as matches are played and simulated.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-white/15 bg-[#091529]">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead className="border-b border-white/15 bg-[#0e1e38] text-[10px] font-black uppercase tracking-widest text-slate-300">
                    <tr>
                      <th className="py-2.5 pl-3 pr-2 w-10">#</th>
                      <th className="py-2.5 px-2">Player</th>
                      <th className="py-2.5 px-2">Club</th>
                      <th className="py-2.5 px-2 text-center">Apps</th>
                      <th className="py-2.5 px-2 text-center">G</th>
                      <th className="py-2.5 px-2 text-center">A</th>
                      <th className="py-2.5 px-2 text-center">CS</th>
                      <th className="py-2.5 pl-2 pr-3 text-right">Avg Rtg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {playerLeaderboard.map((p, idx) => (
                      <tr key={p.playerId} className="hover:bg-white/5">
                        <td className="py-2 pl-3 pr-2 font-clock font-black text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-bold text-white">{p.playerName}</div>
                          <div className="text-[10px] font-semibold text-slate-400">
                            {p.position}
                          </div>
                        </td>
                        <td className="py-2 px-2">
                          <div className="flex items-center gap-1.5">
                            <ClubMiniBadge clubId={p.clubId} size={18} />
                            <span className="font-semibold text-slate-200">{p.clubName}</span>
                          </div>
                        </td>
                        <td className="py-2 px-2 text-center font-clock text-slate-300 tabular-nums">
                          {p.appearances}
                        </td>
                        <td className="py-2 px-2 text-center font-clock font-black text-emerald-300 tabular-nums">
                          {p.goals}
                        </td>
                        <td className="py-2 px-2 text-center font-clock font-black text-sky-300 tabular-nums">
                          {p.assists}
                        </td>
                        <td className="py-2 px-2 text-center font-clock text-slate-300 tabular-nums">
                          {p.cleanSheets}
                        </td>
                        <td className="py-2 pl-2 pr-3 text-right font-clock font-black text-amber-200 tabular-nums">
                          {p.averageRating.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ================= 6. CLUBS (ALL 36 PARTICIPANTS) ================= */}
        {subTab === 'clubs' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {leaguePhaseTable.map((row) => {
              const qRec = qualByClubId.get(row.clubId);
              const isUser = row.clubId === userClubId;
              return (
                <div
                  key={row.clubId}
                  className={`flex items-center justify-between gap-2.5 rounded-2xl border p-3 ${
                    isUser
                      ? 'border-amber-400/65 bg-amber-500/15'
                      : 'border-white/12 bg-[#091529]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ClubMiniBadge clubId={row.clubId} size={30} highlight={isUser} />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-white truncate">
                        {row.clubName}
                      </div>
                      <div className="text-[10px] font-bold text-slate-400 truncate">
                        {row.country} · {qRec?.routeDetail ?? 'UEFA League Phase'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-clock text-xs font-black text-white">#{row.position}</div>
                    <div className="font-clock text-[10px] font-bold text-slate-400">
                      {row.points} pts
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ================= 7. PREVIOUS WINNERS ================= */}
        {subTab === 'winners' && (
          <div className="space-y-2.5">
            {compWinnersHistory.map((rec) => (
              <div
                key={`${rec.competitionId}-${rec.seasonLabel}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#091529] p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-[#0e1e38] px-3 py-2 text-center font-clock text-xs font-black text-amber-300 border border-white/10">
                    {rec.seasonLabel}
                  </div>
                  <ClubMiniBadge clubId={rec.winnerClubId} size={34} highlight />
                  <div>
                    <div className="font-display text-base sm:text-lg font-extrabold text-white flex items-center gap-1.5">
                      <Shield className="h-4 w-4 text-amber-300" />
                      <span>{rec.winnerName}</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-300">
                      Final: <strong className="text-white">{rec.finalScore}</strong> vs{' '}
                      {rec.runnerUpName}
                      {rec.decidedBy === 'penalties'
                        ? ' (Penalties)'
                        : rec.decidedBy === 'extra_time'
                          ? ' (AET)'
                          : ''}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-400">
                      Venue: {rec.venue}
                      {rec.topScorerName
                        ? ` · Top Scorer: ${rec.topScorerName}${rec.topScorerGoals ? ` (${rec.topScorerGoals}G)` : ''}`
                        : ''}
                    </div>
                  </div>
                </div>

                {rec.semiFinalists && rec.semiFinalists.length > 0 && (
                  <div className="text-right">
                    <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Semi-Finalists
                    </div>
                    <div className="text-xs font-bold text-slate-300">
                      {rec.semiFinalists.join(' · ')}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

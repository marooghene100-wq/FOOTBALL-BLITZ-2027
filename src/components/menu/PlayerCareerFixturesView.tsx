import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Play, Star } from 'lucide-react';
import { LEAGUES } from '../../data/football/leagues';
import type { LeagueId } from '../../data/football/types';
import { clubToVisualMeta, realClubToClubDefinition } from '../../game/clubs';
import {
  ensureLeagueSeasonInWorld,
  getClubDisplayMeta,
  getClubFixturesSchedule,
  getLeagueFixturesForRound,
  type CareerSeasonWorldState,
  type SeasonLeagueFixture,
} from '../../game/playerCareerSeason';
import { TeamCrest } from '../TeamCrest';
import { PyramidLeagueOptions } from './PyramidLeagueOptions';

interface PlayerCareerFixturesViewProps {
  seasonWorld: CareerSeasonWorldState;
  selectedLeagueId: LeagueId;
  onSelectLeague: (leagueId: LeagueId) => void;
  userClubId: string | null;
  userLeagueId: LeagueId | null;
  seasonLabel: string;
  currentWeekNumber: number;
  onPlayMatch?: () => void;
  isMatchDayReady?: boolean;
  isRetired?: boolean;
}

export const PlayerCareerFixturesView: React.FC<PlayerCareerFixturesViewProps> = ({
  seasonWorld,
  selectedLeagueId,
  onSelectLeague,
  userClubId,
  userLeagueId,
  seasonLabel,
  currentWeekNumber,
  onPlayMatch,
  isMatchDayReady = false,
  isRetired = false,
}) => {
  const { leagueState } = useMemo(
    () => ensureLeagueSeasonInWorld(seasonWorld, selectedLeagueId, seasonLabel),
    [seasonWorld, selectedLeagueId, seasonLabel]
  );

  const [viewMode, setViewMode] = useState<'round' | 'club'>('round');
  const [selectedRound, setSelectedRound] = useState<number>(() =>
    Math.min(leagueState.totalRounds, Math.max(1, currentWeekNumber))
  );

  useEffect(() => {
    setSelectedRound((prev) =>
      Math.min(leagueState.totalRounds, Math.max(1, prev || leagueState.currentRound || 1))
    );
  }, [leagueState.totalRounds, selectedLeagueId]);

  const roundFixtures = useMemo(
    () => getLeagueFixturesForRound(leagueState, selectedRound),
    [leagueState, selectedRound]
  );

  const clubSchedule = useMemo(() => {
    if (!userClubId || selectedLeagueId !== userLeagueId) return [];
    return getClubFixturesSchedule(leagueState, userClubId);
  }, [leagueState, userClubId, selectedLeagueId, userLeagueId]);

  const selectedLeagueMeta = useMemo(
    () => LEAGUES.find((l) => l.id === selectedLeagueId) ?? LEAGUES[0],
    [selectedLeagueId]
  );

  const displayedFixtures: SeasonLeagueFixture[] =
    viewMode === 'club' && clubSchedule.length > 0 ? clubSchedule : roundFixtures;

  return (
    <section
      data-testid="pc-fixtures-section"
      className="overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34]/96 shadow-[0_18px_44px_rgba(4,12,28,0.68)] ring-2 ring-[#2563eb]/50"
    >
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
        style={{
          background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
          borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <Calendar className="h-5 w-5 text-sky-100 shrink-0" />
          <div>
            <h2
              className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none"
              style={{ textShadow: '0 2px 0 #0a2658' }}
            >
              COMPETITION FIXTURES & RESULTS
            </h2>
            <p className="mt-0.5 text-[11px] font-bold text-sky-100 tabular-nums">
              {selectedLeagueMeta.name} · Season {seasonLabel} · {leagueState.totalRounds} Matchweeks
            </p>
          </div>
        </div>

        {/* League Switcher */}
        <div className="relative">
          <select
            aria-label="Select league fixtures"
            data-testid="pc-fixtures-league-select"
            value={selectedLeagueId}
            onChange={(e) => {
              onSelectLeague(e.target.value as LeagueId);
              setViewMode('round');
            }}
            className="min-h-[44px] appearance-none rounded-xl border-2 border-white/35 bg-[#091529] pl-3 pr-9 py-2 text-xs sm:text-sm font-extrabold text-white shadow focus:outline-none focus:ring-2 focus:ring-amber-300 cursor-pointer"
          >
            <PyramidLeagueOptions userLeagueId={userLeagueId} optionClassName="bg-[#091529] text-white" />
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-sky-300" />
        </div>
      </div>

      <div className="p-3 sm:p-5 space-y-4">
        {/* Controls Row: Matchweek Stepper + View Mode */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-white/14 bg-[#091529] px-3.5 py-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="pc-fixtures-view-round-btn"
              onClick={() => setViewMode('round')}
              className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                viewMode === 'round'
                  ? 'border-sky-300 bg-sky-500/25 text-white'
                  : 'border-white/14 bg-[#0d1c34] text-slate-300 hover:text-white'
              }`}
            >
              Matchweek View
            </button>
            {userClubId && selectedLeagueId === userLeagueId && (
              <button
                type="button"
                data-testid="pc-fixtures-view-club-btn"
                onClick={() => setViewMode('club')}
                className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                  viewMode === 'club'
                    ? 'border-emerald-300 bg-emerald-500/25 text-white'
                    : 'border-white/14 bg-[#0d1c34] text-slate-300 hover:text-white'
                }`}
              >
                Your Club Schedule
              </button>
            )}
          </div>

          {viewMode === 'round' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous round"
                data-testid="pc-fixtures-prev-round"
                disabled={selectedRound <= 1}
                onClick={() => setSelectedRound((r) => Math.max(1, r - 1))}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#0d1c34] text-white hover:bg-[#13294b] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span
                data-testid="pc-fixtures-round-label"
                className="min-w-[130px] text-center font-clock text-xs sm:text-sm font-black text-amber-300 tabular-nums"
              >
                MATCHWEEK {selectedRound} / {leagueState.totalRounds}
              </span>
              <button
                type="button"
                aria-label="Next round"
                data-testid="pc-fixtures-next-round"
                disabled={selectedRound >= leagueState.totalRounds}
                onClick={() =>
                  setSelectedRound((r) => Math.min(leagueState.totalRounds, r + 1))
                }
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#0d1c34] text-white hover:bg-[#13294b] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Fixtures Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {displayedFixtures.map((fix) => {
            const homeClub = getClubDisplayMeta(fix.homeClubId);
            const awayClub = getClubDisplayMeta(fix.awayClubId);
            const homeVisual = clubToVisualMeta(realClubToClubDefinition(homeClub), 'home');
            const awayVisual = clubToVisualMeta(realClubToClubDefinition(awayClub), 'home');
            const involvesUser =
              Boolean(userClubId) &&
              (fix.homeClubId === userClubId || fix.awayClubId === userClubId);
            const isDone = fix.status === 'completed';

            const homeEvents = fix.events.filter((e) => e.team === 'home');
            const awayEvents = fix.events.filter((e) => e.team === 'away');

            return (
              <div
                key={fix.fixtureId}
                data-testid={`pc-fixture-card-${fix.fixtureId}`}
                className={`rounded-2xl border p-3.5 space-y-2.5 ${
                  involvesUser
                    ? 'border-emerald-400/55 bg-emerald-500/10'
                    : 'border-white/12 bg-[#091529]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider">
                  <span className="text-slate-400 tabular-nums">
                    Matchweek {fix.round} · {homeClub.stadium}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {fix.playedByUser && (
                      <span className="rounded border border-sky-400/45 bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-black text-sky-200">
                        PLAYED LIVE
                      </span>
                    )}
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-black ${
                        isDone
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                          : 'bg-white/10 text-slate-300 border border-white/15'
                      }`}
                    >
                      {isDone ? 'FT' : 'SCHEDULED'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-11 items-center gap-2">
                  {/* Home Club */}
                  <div className="col-span-4 flex items-center justify-end gap-2 min-w-0 text-right">
                    <span
                      className={`truncate text-xs sm:text-sm font-extrabold ${
                        fix.homeClubId === userClubId ? 'text-emerald-200' : 'text-white'
                      }`}
                    >
                      {homeClub.shortName}
                    </span>
                    <TeamCrest team="blue" visual={homeVisual} size={28} className="shrink-0" />
                  </div>

                  {/* Score / VS */}
                  <div className="col-span-3 text-center">
                    {isDone ? (
                      <span className="inline-block rounded-lg border border-white/15 bg-[#0d1c34] px-2.5 py-1 font-clock text-base sm:text-lg font-black text-white tabular-nums">
                        {fix.homeGoals} – {fix.awayGoals}
                      </span>
                    ) : (
                      <span className="inline-block rounded-lg border border-white/10 bg-[#0d1c34] px-2.5 py-1 font-display text-xs font-extrabold text-amber-300 tracking-wider">
                        VS
                      </span>
                    )}
                  </div>

                  {/* Away Club */}
                  <div className="col-span-4 flex items-center justify-start gap-2 min-w-0 text-left">
                    <TeamCrest team="red" visual={awayVisual} size={28} className="shrink-0" />
                    <span
                      className={`truncate text-xs sm:text-sm font-extrabold ${
                        fix.awayClubId === userClubId ? 'text-emerald-200' : 'text-white'
                      }`}
                    >
                      {awayClub.shortName}
                    </span>
                  </div>
                </div>

                {/* Goalscorers & POTM Summary */}
                {isDone && (fix.events.length > 0 || fix.potmPlayerName) && (
                  <div className="border-t border-white/10 pt-2 space-y-1 text-[11px]">
                    {fix.events.length > 0 && (
                      <div className="grid grid-cols-2 gap-2 text-slate-300">
                        <div className="space-y-0.5">
                          {homeEvents.map((ev, i) => (
                            <p key={i} className="truncate font-semibold">
                              ⚽ {ev.scorerName} {ev.minute}&apos;
                              {ev.assisterName ? (
                                <span className="text-slate-400"> ({ev.assisterName})</span>
                              ) : null}
                            </p>
                          ))}
                        </div>
                        <div className="space-y-0.5 text-right">
                          {awayEvents.map((ev, i) => (
                            <p key={i} className="truncate font-semibold">
                              ⚽ {ev.scorerName} {ev.minute}&apos;
                              {ev.assisterName ? (
                                <span className="text-slate-400"> ({ev.assisterName})</span>
                              ) : null}
                            </p>
                          ))}
                        </div>
                      </div>
                    )}
                    {fix.potmPlayerName && (
                      <div className="flex items-center justify-center gap-1 pt-0.5 text-[10px] font-extrabold text-amber-300">
                        <Star className="h-3 w-3 fill-amber-300 shrink-0" />
                        <span>
                          POTM: {fix.potmPlayerName} ({fix.potmRating?.toFixed(1)})
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {!isDone &&
                  involvesUser &&
                  fix.round === currentWeekNumber &&
                  isMatchDayReady &&
                  !isRetired &&
                  onPlayMatch && (
                    <button
                      type="button"
                      onClick={onPlayMatch}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-300/60 bg-gradient-to-b from-[#34d92d] to-[#118b16] px-3 py-2 font-display text-sm font-extrabold uppercase tracking-wider text-white hover:brightness-105 cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-white" />
                      <span>Play Matchweek {fix.round}</span>
                    </button>
                  )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

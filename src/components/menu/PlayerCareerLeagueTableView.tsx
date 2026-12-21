import React, { useMemo } from 'react';
import { Award, ChevronDown, ShieldCheck, Trophy } from 'lucide-react';
import { LEAGUES } from '../../data/football/leagues';
import type { LeagueId } from '../../data/football/types';
import { clubToVisualMeta, realClubToClubDefinition } from '../../game/clubs';
import { PYRAMID_DIVISION_RULES } from '../../game/footballPyramid';
import {
  computeLeagueStandings,
  ensureLeagueSeasonInWorld,
  getLeagueCompetitionRules,
  type CareerSeasonWorldState,
  type LeagueZoneRule,
} from '../../game/playerCareerSeason';
import { TeamCrest } from '../TeamCrest';
import { PyramidLeagueOptions } from './PyramidLeagueOptions';

interface PlayerCareerLeagueTableViewProps {
  seasonWorld: CareerSeasonWorldState;
  selectedLeagueId: LeagueId;
  onSelectLeague: (leagueId: LeagueId) => void;
  userClubId: string | null;
  userLeagueId: LeagueId | null;
  seasonLabel: string;
}

function getZoneToneClasses(tone: LeagueZoneRule['tone']): {
  bar: string;
  badge: string;
  dot: string;
} {
  switch (tone) {
    case 'emerald':
      return {
        bar: 'border-l-4 border-l-emerald-400',
        badge: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
        dot: 'bg-emerald-400',
      };
    case 'sky':
      return {
        bar: 'border-l-4 border-l-sky-400',
        badge: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
        dot: 'bg-sky-400',
      };
    case 'amber':
      return {
        bar: 'border-l-4 border-l-amber-400',
        badge: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
        dot: 'bg-amber-400',
      };
    case 'orange':
      return {
        bar: 'border-l-4 border-l-orange-400',
        badge: 'border-orange-400/50 bg-orange-500/20 text-orange-200',
        dot: 'bg-orange-400',
      };
    case 'rose':
      return {
        bar: 'border-l-4 border-l-rose-500',
        badge: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
        dot: 'bg-rose-500',
      };
  }
}

export const PlayerCareerLeagueTableView: React.FC<PlayerCareerLeagueTableViewProps> = ({
  seasonWorld,
  selectedLeagueId,
  onSelectLeague,
  userClubId,
  userLeagueId,
  seasonLabel,
}) => {
  const { leagueState } = useMemo(
    () => ensureLeagueSeasonInWorld(seasonWorld, selectedLeagueId, seasonLabel),
    [seasonWorld, selectedLeagueId, seasonLabel]
  );

  const standings = useMemo(
    () =>
      computeLeagueStandings(
        leagueState,
        userClubId,
        seasonWorld.clubLeagueAssignments
      ),
    [leagueState, userClubId, seasonWorld.clubLeagueAssignments]
  );

  const rules = useMemo(() => getLeagueCompetitionRules(selectedLeagueId), [selectedLeagueId]);
  const pyramidRule = PYRAMID_DIVISION_RULES[selectedLeagueId];
  const selectedLeagueMeta = useMemo(
    () => LEAGUES.find((l) => l.id === selectedLeagueId) ?? LEAGUES[0],
    [selectedLeagueId]
  );

  const completedFixturesCount = leagueState.fixtures.filter(
    (f) => f.status === 'completed'
  ).length;

  return (
    <section
      data-testid="pc-league-table-section"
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
          <Trophy className="h-5 w-5 text-amber-200 shrink-0" />
          <div>
            <h2
              className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none"
              style={{ textShadow: '0 2px 0 #0a2658' }}
            >
              LEAGUE STANDINGS · {selectedLeagueMeta.name.toUpperCase()}
            </h2>
            <p className="mt-0.5 text-[11px] font-bold text-sky-100 tabular-nums">
              {selectedLeagueMeta.country} · Season {seasonLabel} · Matchweek{' '}
              {leagueState.currentRound} / {leagueState.totalRounds} ({completedFixturesCount} Matches Played)
            </p>
          </div>
        </div>

        {/* Competition Selector */}
        <div className="flex items-center gap-2">
          <label htmlFor="pc-table-league-select" className="sr-only">
            Select Competition
          </label>
          <div className="relative">
            <select
              id="pc-table-league-select"
              data-testid="pc-table-league-select"
              value={selectedLeagueId}
              onChange={(e) => onSelectLeague(e.target.value as LeagueId)}
              className="min-h-[44px] appearance-none rounded-xl border-2 border-white/35 bg-[#091529] pl-3 pr-9 py-2 text-xs sm:text-sm font-extrabold text-white shadow focus:outline-none focus:ring-2 focus:ring-amber-300 cursor-pointer"
            >
              <PyramidLeagueOptions userLeagueId={userLeagueId} optionClassName="bg-[#091529] text-white" />
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-sky-300" />
          </div>
        </div>
      </div>

      <div className="p-3 sm:p-5 space-y-4">
        {/* Standings Table */}
        <div className="overflow-x-auto rounded-2xl border border-white/14 bg-[#091529]">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/15 bg-[#102342] text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
                <th className="py-2.5 pl-3 pr-2 w-12 text-center">Pos</th>
                <th className="py-2.5 px-2">Club</th>
                <th className="py-2.5 px-2 text-center tabular-nums">P</th>
                <th className="py-2.5 px-2 text-center tabular-nums">W</th>
                <th className="py-2.5 px-2 text-center tabular-nums">D</th>
                <th className="py-2.5 px-2 text-center tabular-nums">L</th>
                <th className="py-2.5 px-2 text-center tabular-nums hidden sm:table-cell">GF</th>
                <th className="py-2.5 px-2 text-center tabular-nums hidden sm:table-cell">GA</th>
                <th className="py-2.5 px-2 text-center tabular-nums">GD</th>
                <th className="py-2.5 px-2 text-center tabular-nums text-amber-300">Pts</th>
                <th className="py-2.5 pl-2 pr-3 text-right hidden md:table-cell">Form</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {standings.map((row) => {
                const visual = clubToVisualMeta(realClubToClubDefinition(row.club), 'home');
                const zoneStyle = row.zone ? getZoneToneClasses(row.zone.tone) : null;
                return (
                  <tr
                    key={row.club.id}
                    data-testid={`pc-table-row-${row.club.id}`}
                    className={`transition-colors ${
                      zoneStyle ? zoneStyle.bar : 'border-l-4 border-l-transparent'
                    } ${
                      row.isUserClub
                        ? 'bg-emerald-500/18 hover:bg-emerald-500/24'
                        : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <td className="py-2.5 pl-2.5 pr-2 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <span
                          className={`font-clock text-sm font-black tabular-nums ${
                            row.position === 1
                              ? 'text-amber-300'
                              : row.isUserClub
                                ? 'text-emerald-200'
                                : 'text-white'
                          }`}
                        >
                          {row.position}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TeamCrest
                          team="blue"
                          visual={visual}
                          size={26}
                          className="shrink-0"
                        />
                        <span
                          className={`truncate font-bold ${
                            row.isUserClub ? 'text-emerald-200' : 'text-white'
                          }`}
                        >
                          {row.club.name}
                        </span>
                        {row.isUserClub && (
                          <span className="shrink-0 rounded border border-emerald-300/60 bg-emerald-400/25 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-emerald-100">
                            YOU
                          </span>
                        )}
                        {row.zone && (
                          <span
                            className={`hidden sm:inline-block shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${
                              zoneStyle?.badge ?? ''
                            }`}
                          >
                            {row.zone.shortLabel}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-center font-clock font-bold text-slate-200 tabular-nums">
                      {row.played}
                    </td>
                    <td className="py-2.5 px-2 text-center font-clock font-bold text-emerald-300 tabular-nums">
                      {row.won}
                    </td>
                    <td className="py-2.5 px-2 text-center font-clock font-bold text-slate-300 tabular-nums">
                      {row.drawn}
                    </td>
                    <td className="py-2.5 px-2 text-center font-clock font-bold text-rose-300 tabular-nums">
                      {row.lost}
                    </td>
                    <td className="py-2.5 px-2 text-center font-clock font-semibold text-slate-300 tabular-nums hidden sm:table-cell">
                      {row.gf}
                    </td>
                    <td className="py-2.5 px-2 text-center font-clock font-semibold text-slate-300 tabular-nums hidden sm:table-cell">
                      {row.ga}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-center font-clock font-bold tabular-nums ${
                        row.gd > 0
                          ? 'text-emerald-300'
                          : row.gd < 0
                            ? 'text-rose-300'
                            : 'text-slate-300'
                      }`}
                    >
                      {row.gd > 0 ? `+${row.gd}` : row.gd}
                    </td>
                    <td className="py-2.5 px-2 text-center font-clock text-base font-black text-amber-300 tabular-nums">
                      {row.points}
                    </td>
                    <td className="py-2.5 pl-2 pr-3 text-right hidden md:table-cell">
                      <div className="inline-flex items-center justify-end gap-1">
                        {row.recentForm.length === 0 ? (
                          <span className="text-[11px] font-semibold text-slate-500">—</span>
                        ) : (
                          row.recentForm.map((res, idx) => (
                            <span
                              key={idx}
                              className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-black ${
                                res === 'W'
                                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                                  : res === 'D'
                                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                                    : 'bg-rose-500/25 text-rose-200 border border-rose-400/50'
                              }`}
                            >
                              {res}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Zone Legend & Tiebreakers */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-[#091529] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {rules.zones.map((zone) => {
              const tone = getZoneToneClasses(zone.tone);
              return (
                <div key={zone.id} className="flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 rounded-sm ${tone.dot}`} />
                  <span className="font-extrabold text-white">
                    {zone.minRank === zone.maxRank
                      ? `#${zone.minRank}`
                      : `#${zone.minRank}–${zone.maxRank}`}
                  </span>
                  <span className="font-semibold text-slate-300">
                    {zone.label} ({zone.shortLabel})
                  </span>
                </div>
              );
            })}
          </div>
          <div className="flex flex-col items-start sm:items-end gap-1 text-[11px] font-semibold text-slate-400">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-sky-300 shrink-0" />
              <span>Tiebreakers: {rules.tiebreakerSummary}</span>
            </div>
            {pyramidRule && (
              <span className="text-sky-200/90">
                Tier {pyramidRule.tier} · {pyramidRule.playoffFormatSummary}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

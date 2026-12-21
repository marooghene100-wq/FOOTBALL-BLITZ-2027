import React, { useMemo, useState } from 'react';
import { BarChart3, ChevronDown, Info, Medal } from 'lucide-react';
import { LEAGUES } from '../../data/football/leagues';
import { findOfflineClubById } from '../../data/football/offlineDb';
import type { LeagueId } from '../../data/football/types';
import { clubToVisualMeta, realClubToClubDefinition } from '../../game/clubs';
import {
  PLAYER_LEADERBOARD_CATEGORIES,
  computeLeaguePlayerLeaderboard,
  ensureLeagueSeasonInWorld,
  type CareerSeasonWorldState,
  type PlayerLeaderboardCategoryId,
} from '../../game/playerCareerSeason';
import { TeamCrest } from '../TeamCrest';
import { CreatedPlayerAvatar } from './ExhibitionCardArtwork';
import { PyramidLeagueOptions } from './PyramidLeagueOptions';

interface PlayerCareerStatsViewProps {
  seasonWorld: CareerSeasonWorldState;
  selectedLeagueId: LeagueId;
  onSelectLeague: (leagueId: LeagueId) => void;
  userPlayerId: string;
  userLeagueId: LeagueId | null;
  seasonLabel: string;
}

export const PlayerCareerStatsView: React.FC<PlayerCareerStatsViewProps> = ({
  seasonWorld,
  selectedLeagueId,
  onSelectLeague,
  userPlayerId,
  userLeagueId,
  seasonLabel,
}) => {
  const [selectedCategory, setSelectedCategory] =
    useState<PlayerLeaderboardCategoryId>('golden_boot');

  const { leagueState } = useMemo(
    () => ensureLeagueSeasonInWorld(seasonWorld, selectedLeagueId, seasonLabel),
    [seasonWorld, selectedLeagueId, seasonLabel]
  );

  const rows = useMemo(
    () => computeLeaguePlayerLeaderboard(leagueState, selectedCategory, 25),
    [leagueState, selectedCategory]
  );

  const categoryMeta = useMemo(
    () =>
      PLAYER_LEADERBOARD_CATEGORIES.find((c) => c.id === selectedCategory) ??
      PLAYER_LEADERBOARD_CATEGORIES[0],
    [selectedCategory]
  );

  const selectedLeagueMeta = useMemo(
    () => LEAGUES.find((l) => l.id === selectedLeagueId) ?? LEAGUES[0],
    [selectedLeagueId]
  );

  return (
    <section
      data-testid="pc-player-stats-section"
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
          <BarChart3 className="h-5 w-5 text-amber-200 shrink-0" />
          <div>
            <h2
              className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none"
              style={{ textShadow: '0 2px 0 #0a2658' }}
            >
              PLAYER STATISTICS LEADERBOARDS
            </h2>
            <p className="mt-0.5 text-[11px] font-bold text-sky-100">
              {selectedLeagueMeta.name} · Season {seasonLabel} · Matchweek {leagueState.currentRound} /{' '}
              {leagueState.totalRounds}
            </p>
          </div>
        </div>

        {/* League Switcher */}
        <div className="relative">
          <select
            aria-label="Select competition player statistics"
            data-testid="pc-stats-league-select"
            value={selectedLeagueId}
            onChange={(e) => onSelectLeague(e.target.value as LeagueId)}
            className="min-h-[44px] appearance-none rounded-xl border-2 border-white/35 bg-[#091529] pl-3 pr-9 py-2 text-xs sm:text-sm font-extrabold text-white shadow focus:outline-none focus:ring-2 focus:ring-amber-300 cursor-pointer"
          >
            <PyramidLeagueOptions userLeagueId={userLeagueId} optionClassName="bg-[#091529] text-white" />
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-sky-300" />
        </div>
      </div>

      <div className="p-3 sm:p-5 space-y-4">
        {/* Leaderboard Category Tabs */}
        <div
          role="tablist"
          aria-label="Player statistics categories"
          className="flex flex-wrap gap-1.5"
        >
          {PLAYER_LEADERBOARD_CATEGORIES.map((cat) => {
            const active = cat.id === selectedCategory;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`pc-stats-cat-${cat.id}`}
                onClick={() => setSelectedCategory(cat.id)}
                className={`min-h-[42px] whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-extrabold tracking-wide cursor-pointer transition-colors ${
                  active
                    ? 'border-amber-300 bg-amber-400/20 text-amber-200 shadow'
                    : 'border-white/14 bg-[#091529] text-slate-300 hover:border-white/30 hover:text-white'
                }`}
              >
                {cat.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Active Category Description */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#091529] px-3.5 py-2.5">
          <div>
            <h3 className="font-display text-lg font-extrabold tracking-wider text-white uppercase">
              {categoryMeta.label}
            </h3>
            <p className="text-[11px] font-semibold text-slate-400">
              {categoryMeta.description}
            </p>
          </div>
          {selectedCategory === 'clean_sheets' && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-200">
              <Info className="h-3.5 w-3.5 shrink-0" />
              Credited only when on the pitch with 0 goals conceded
            </span>
          )}
        </div>

        {/* Empty State before Matchweek 1 */}
        {rows.length === 0 ? (
          <div
            data-testid="pc-player-stats-empty"
            className="rounded-2xl border border-dashed border-white/15 bg-[#091529] px-5 py-8 text-center"
          >
            <Medal className="h-8 w-8 text-amber-300/70 mx-auto mb-2" />
            <p className="font-display text-lg font-extrabold text-white">
              No Completed Fixtures in {selectedLeagueMeta.name} Yet
            </p>
            <p className="mt-1 text-xs font-semibold text-slate-400">
              Advance your career calendar to Match Day and play your Matchweek 1 fixture to populate league goals, assists, clean sheets, and player ratings.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-white/14 bg-[#091529]">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/15 bg-[#102342] text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
                  <th className="py-2.5 pl-3 pr-2 w-14 text-center">Rank</th>
                  <th className="py-2.5 px-2">Player</th>
                  <th className="py-2.5 px-2">Club</th>
                  <th className="py-2.5 px-2 text-center">Pos</th>
                  <th className="py-2.5 px-2 hidden sm:table-cell">Context</th>
                  <th className="py-2.5 pl-2 pr-3 text-right text-amber-300">
                    {categoryMeta.statLabel}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {rows.map((row) => {
                  const rec = row.player;
                  const club = findOfflineClubById(rec.clubId);
                  const clubVisual = club
                    ? clubToVisualMeta(realClubToClubDefinition(club), 'home')
                    : null;
                  const isUser = rec.playerId === userPlayerId || rec.isCreatedPlayer;
                  const rankDisplay = row.sharedRank ? `=${row.rank}` : `${row.rank}`;

                  return (
                    <tr
                      key={`${selectedCategory}-${rec.playerId}`}
                      data-testid={`pc-stats-row-${rec.playerId}`}
                      className={
                        isUser
                          ? 'bg-emerald-500/18 hover:bg-emerald-500/24'
                          : 'hover:bg-white/[0.04]'
                      }
                    >
                      <td className="py-2.5 pl-3 pr-2 text-center">
                        <span
                          className={`font-clock text-sm font-black tabular-nums ${
                            row.rank === 1
                              ? 'text-amber-300'
                              : row.rank <= 3
                                ? 'text-sky-200'
                                : 'text-slate-300'
                          }`}
                        >
                          {rankDisplay}
                        </span>
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isUser && rec.skinTone && rec.hairColor ? (
                            <div className="rounded-lg border border-emerald-400/50 bg-[#0d1c34] p-0.5 shrink-0">
                              <CreatedPlayerAvatar
                                shirtNumber={rec.shirtNumber ?? 9}
                                skinTone={rec.skinTone}
                                hairColor={rec.hairColor}
                                isGoalkeeper={rec.position === 'GK'}
                                heightCm={rec.heightCm ?? 180}
                                className="h-8 w-8"
                              />
                            </div>
                          ) : (
                            <div
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#102342] font-clock text-[11px] font-black text-sky-200 tabular-nums"
                            >
                              #{rec.shirtNumber ?? rec.overall}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`truncate font-bold ${
                                  isUser ? 'text-emerald-200' : 'text-white'
                                }`}
                              >
                                {rec.playerName}
                              </span>
                              {isUser && (
                                <span className="shrink-0 rounded border border-emerald-300/60 bg-emerald-400/25 px-1.5 py-0.5 text-[9px] font-black uppercase text-emerald-100">
                                  YOU
                                </span>
                              )}
                            </div>
                            <span className="block text-[10px] font-semibold text-slate-400 sm:hidden">
                              {row.secondaryNote}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {clubVisual && (
                            <TeamCrest
                              team="blue"
                              visual={clubVisual}
                              size={20}
                              className="shrink-0"
                            />
                          )}
                          <span className="truncate text-xs font-semibold text-slate-200">
                            {rec.clubName}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-2 text-center">
                        <span className="inline-block rounded border border-white/15 bg-white/8 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-200">
                          {rec.position}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-xs font-semibold text-slate-400 tabular-nums hidden sm:table-cell">
                        {row.secondaryNote}
                      </td>
                      <td className="py-2.5 pl-2 pr-3 text-right font-clock text-base sm:text-lg font-black text-amber-300 tabular-nums">
                        {row.formattedValue}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};

import React from 'react';
import { ArrowLeft, CheckCircle2, Home, Shield, Star } from 'lucide-react';
import {
  ATTRIBUTE_DEFINITIONS,
  GOALKEEPER_ATTRIBUTE_KEYS,
  OUTFIELD_ATTRIBUTE_GROUPS,
  PLAYER_ROLES,
  POSITION_PRIORITY_ATTRIBUTES,
  calculatePositionOverall,
} from '../../data/football/attributes';
import {
  ensureDetailedAttributes,
  getRatingColorClass,
  getRatingTierLabel,
} from '../../data/football/ratings';
import type { PositionCode } from '../../data/football/types';
import {
  formatHeightImperial,
  getArchetypeMeta,
  getCareerPositionMeta,
  type CareerPositionCode,
  type PlayerCareerSave,
} from '../../game/playerCareer';
import { CreatedPlayerAvatar } from './ExhibitionCardArtwork';
import { StadiumMenuBackdrop } from './StadiumMenuBackdrop';

interface PlayerCareerOverviewProps {
  save: PlayerCareerSave;
  onBackToCareerHome: () => void;
  onBackToMainMenu: () => void;
}

function getBarColorClass(value: number): string {
  if (value >= 86) return 'bg-emerald-400';
  if (value >= 78) return 'bg-sky-400';
  if (value >= 68) return 'bg-amber-400';
  if (value >= 55) return 'bg-orange-400';
  return 'bg-slate-400';
}

function getValueTextClass(value: number): string {
  if (value >= 86) return 'text-emerald-300';
  if (value >= 78) return 'text-sky-200';
  if (value >= 68) return 'text-amber-200';
  return 'text-slate-300';
}

export const PlayerCareerOverview: React.FC<PlayerCareerOverviewProps> = ({
  save,
  onBackToCareerHome,
  onBackToMainMenu,
}) => {
  const { player } = save;
  const detailed = ensureDetailedAttributes(player);
  const posMeta = getCareerPositionMeta(player.primaryPosition as CareerPositionCode);
  const archetypeMeta = player.archetype ? getArchetypeMeta(player.archetype) : null;
  const roleMeta = player.role ? PLAYER_ROLES[player.role] : null;
  const prioritySet = new Set(POSITION_PRIORITY_ATTRIBUTES[player.primaryPosition] ?? []);

  const secondaryEntries: Array<{ pos: PositionCode; rating: number }> =
    player.secondaryPositions.map((pos) => ({
      pos,
      rating:
        player.secondaryRatings?.[pos] ?? calculatePositionOverall(pos, detailed),
    }));

  return (
    <div
      data-testid="player-career-overview"
      className="absolute inset-0 z-30 flex flex-col overflow-hidden select-none"
    >
      <StadiumMenuBackdrop />

      <div className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden">
      <div className="mx-auto flex w-full max-w-[1060px] flex-col gap-4 px-3 py-3 sm:px-6 sm:py-5 pb-8">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="pc-overview-home-btn"
              onClick={onBackToCareerHome}
              className="flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[#3b5272] bg-gradient-to-b from-[#25354c] to-[#131e2e] px-3.5 py-2 font-display text-lg font-extrabold tracking-wider text-white shadow-[0_4px_0_#09101a] hover:brightness-110 active:translate-y-0.5 transition-transform whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
            >
              <ArrowLeft className="h-5 w-5 text-sky-300 shrink-0" />
              <span>CAREER HOME</span>
            </button>

            <button
              type="button"
              data-testid="pc-overview-menu-btn"
              onClick={onBackToMainMenu}
              className="flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[#3b5272] bg-[#0f1d33]/92 px-3.5 py-2 font-display text-lg font-extrabold tracking-wider text-slate-200 hover:bg-[#182d4d] hover:text-white transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
            >
              <Home className="h-4 w-4 text-sky-300 shrink-0" />
              <span>MAIN MENU</span>
            </button>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
            <span>Saved Locally Offline</span>
          </div>
        </header>

        {/* Hero Player Profile Card */}
        <section className="overflow-hidden rounded-[22px] border-2 border-white/25 bg-[#091529]/96 shadow-[0_20px_50px_rgba(4,12,28,0.7)]">
          <div className="flex flex-col sm:flex-row items-center sm:items-start justify-between gap-4 border-b border-white/12 bg-gradient-to-r from-[#11264a] via-[#0c1b36] to-[#11264a] px-4 py-4 sm:px-6 sm:py-5">
            <div className="flex flex-col sm:flex-row items-center gap-4 min-w-0 text-center sm:text-left">
              <div className="rounded-2xl border border-white/15 bg-gradient-to-b from-[#16315a] to-[#0a1830] p-2 shrink-0">
                <CreatedPlayerAvatar
                  shirtNumber={player.shirtNumber}
                  skinTone={player.skinTone}
                  hairColor={player.hairColor}
                  isGoalkeeper={player.primaryPosition === 'GK'}
                  heightCm={player.heightCm ?? 180}
                  className="h-[114px] w-[114px]"
                />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                  <span className="rounded bg-white/12 px-2 py-0.5 font-clock text-xs font-extrabold text-slate-100 tabular-nums">
                    #{player.shirtNumber}
                  </span>
                  <span className="rounded bg-sky-400/20 border border-sky-400/40 px-2 py-0.5 text-xs font-extrabold text-sky-200">
                    {player.primaryPosition} · {posMeta.name}
                  </span>
                  {archetypeMeta && (
                    <span
                      data-testid="pc-overview-archetype"
                      className="rounded bg-amber-400/20 border border-amber-300/40 px-2 py-0.5 text-xs font-extrabold text-amber-200"
                    >
                      {archetypeMeta.name}
                    </span>
                  )}
                </div>

                <h1
                  data-testid="pc-overview-player-name"
                  className="mt-1.5 font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-white leading-none"
                >
                  {player.fullName}
                </h1>

                <div className="mt-2 flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1 text-xs sm:text-sm font-semibold text-slate-300">
                  <span>{player.nationality}</span>
                  <span className="text-white/25">·</span>
                  <span>Age {player.age}</span>
                  {player.heightCm && (
                    <>
                      <span className="text-white/25">·</span>
                      <span>
                        {player.heightCm} cm ({formatHeightImperial(player.heightCm)})
                      </span>
                    </>
                  )}
                  <span className="text-white/25">·</span>
                  <span>{player.preferredFoot} Foot</span>
                </div>

                <div
                  data-testid="pc-overview-player-id"
                  className="mt-1.5 font-mono text-[11px] font-semibold text-slate-400"
                >
                  Player ID: {player.id}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="flex flex-col items-center">
                <span className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  OVR
                </span>
                <span
                  data-testid="pc-overview-ovr"
                  className={`rounded-2xl px-4 py-2 font-clock text-4xl font-black leading-none tabular-nums shadow ${getRatingColorClass(
                    player.overall
                  )}`}
                >
                  {player.overall}
                </span>
                <span className="mt-1 text-xs font-extrabold uppercase tracking-wider text-slate-200">
                  {getRatingTierLabel(player.overall)}
                </span>
              </div>

              <div className="flex flex-col items-center">
                <span className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                  POTENTIAL
                </span>
                <span
                  data-testid="pc-overview-potential"
                  className="rounded-2xl border-2 border-amber-400/55 bg-gradient-to-b from-amber-500/30 to-amber-600/15 px-3.5 py-2 font-clock text-3xl font-black leading-none text-amber-200 tabular-nums shadow"
                >
                  {save.development?.potential ?? player.potential ?? player.overall}
                </span>
                <span className="mt-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-200/80 tabular-nums">
                  FIT {save.development?.fitness ?? 100}%
                </span>
              </div>
            </div>
          </div>

          {/* Profile Info & Position Fit Strip */}
          <div className="p-4 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {archetypeMeta && (
                <div className="rounded-xl border border-white/12 bg-white/[0.04] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    <Shield className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Archetype · {archetypeMeta.name}
                      {roleMeta ? ` (${roleMeta.shortLabel})` : ''}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium leading-relaxed text-slate-200">
                    {archetypeMeta.tagline}
                  </p>
                </div>
              )}

              <div className="rounded-xl border border-white/12 bg-white/[0.04] p-3">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                  Position Ratings
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-400/15 px-2.5 py-1 text-xs font-extrabold text-white">
                    <span className="text-sky-200">{player.primaryPosition}</span>
                    <span className="font-clock tabular-nums">{player.overall}</span>
                  </span>
                  {secondaryEntries.length > 0 ? (
                    secondaryEntries.map((entry) => (
                      <span
                        key={entry.pos}
                        data-testid={`pc-overview-secondary-${entry.pos}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-xs font-bold text-slate-200"
                      >
                        <span className="text-slate-300">{entry.pos}</span>
                        <span
                          className={`font-clock font-black tabular-nums ${getValueTextClass(
                            entry.rating
                          )}`}
                        >
                          {entry.rating}
                        </span>
                      </span>
                    ))
                  ) : (
                    <span className="text-xs font-semibold text-slate-400">
                      Specialist {player.primaryPosition}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Priority Attributes Legend */}
            <div className="flex items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3.5 py-2 text-xs font-semibold text-amber-100">
              <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300 shrink-0" />
              <span>
                Priority attributes for <strong className="text-white">{player.primaryPosition}</strong> carry the highest weight in overall rating &amp; match performance.
              </span>
            </div>

            {/* Complete Football Blitz 2027 Attribute Breakdown */}
            {detailed.kind === 'goalkeeper' ? (
              <div
                data-testid="pc-overview-gk-attributes"
                className="rounded-xl border border-amber-300/25 bg-[#0d1c34]/95 p-4"
              >
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <div>
                    <h2 className="font-display text-xl font-extrabold tracking-wider text-amber-300 uppercase">
                      Goalkeeping Attributes (10)
                    </h2>
                    <p className="text-xs font-medium text-slate-300">
                      Position-weighted Football Blitz 2027 goalkeeper attribute profile.
                    </p>
                  </div>
                  <span
                    className={`rounded-lg px-2.5 py-1 font-clock text-lg font-black tabular-nums ${getRatingColorClass(
                      player.overall
                    )}`}
                  >
                    {player.overall}
                  </span>
                </div>

                <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                  {GOALKEEPER_ATTRIBUTE_KEYS.map((key) => {
                    const def = ATTRIBUTE_DEFINITIONS[key];
                    const val = detailed[key];
                    const isPriority = prioritySet.has(key);
                    return (
                      <div key={key} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex items-center gap-1.5 font-bold text-slate-100 truncate">
                            {isPriority && (
                              <Star className="h-3 w-3 fill-amber-300 text-amber-300 shrink-0" />
                            )}
                            <span className="truncate">{def.label}</span>
                          </span>
                          <span
                            className={`font-clock font-black tabular-nums ${getValueTextClass(
                              val
                            )}`}
                          >
                            {val}
                          </span>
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
              </div>
            ) : (
              <div
                data-testid="pc-overview-outfield-attributes"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
              >
                {OUTFIELD_ATTRIBUTE_GROUPS.map((group) => {
                  const summaryVal =
                    player.attributes.kind === 'outfield'
                      ? player.attributes[group.summaryKey]
                      : Math.round(
                          group.keys.reduce((acc, k) => acc + detailed[k], 0) / group.keys.length
                        );
                  return (
                    <div
                      key={group.id}
                      className="rounded-xl border border-white/12 bg-[#0d1c34]/95 p-3.5"
                    >
                      <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                        <h2 className="font-display text-lg font-extrabold tracking-wider text-white uppercase">
                          {group.label}
                        </h2>
                        <span
                          className={`rounded px-2 py-0.5 font-clock text-sm font-black tabular-nums ${getRatingColorClass(
                            summaryVal
                          )}`}
                        >
                          {summaryVal}
                        </span>
                      </div>

                      <div className="mt-2.5 space-y-2">
                        {group.keys.map((key) => {
                          const def = ATTRIBUTE_DEFINITIONS[key];
                          const val = detailed[key];
                          const isPriority = prioritySet.has(key);
                          return (
                            <div key={key} className="flex flex-col gap-0.5">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span
                                  className={`flex items-center gap-1 truncate ${
                                    isPriority
                                      ? 'font-extrabold text-white'
                                      : 'font-semibold text-slate-300'
                                  }`}
                                >
                                  {isPriority && (
                                    <Star className="h-3 w-3 fill-amber-300 text-amber-300 shrink-0" />
                                  )}
                                  <span className="truncate">{def.label}</span>
                                </span>
                                <span
                                  className={`font-clock font-black tabular-nums ${getValueTextClass(
                                    val
                                  )}`}
                                >
                                  {val}
                                </span>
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
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
      </div>
    </div>
  );
};

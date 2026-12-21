import React, { useEffect } from 'react';
import { Shield, Star, X } from 'lucide-react';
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
import type {
  ClubMeta,
  NextSeasonRosterStatus,
  PlayerRecord,
  PositionCode,
} from '../../data/football/types';
import { TeamCrest } from '../TeamCrest';

const NEXT_SEASON_STATUS_BADGE: Record<
  NextSeasonRosterStatus,
  { label: string; cls: string }
> = {
  under_contract_2027: {
    label: '2027: Under Contract',
    cls: 'border-emerald-400/40 bg-emerald-500/18 text-emerald-200',
  },
  option_exercised_2027: {
    label: '2027: Option Exercised',
    cls: 'border-sky-400/40 bg-sky-500/18 text-sky-200',
  },
  option_declined_2027: {
    label: '2027: Option Declined',
    cls: 'border-rose-400/45 bg-rose-500/20 text-rose-200',
  },
  out_of_contract_2027: {
    label: '2027: Departing / Out of Contract',
    cls: 'border-rose-400/45 bg-rose-500/20 text-rose-200',
  },
  loan_ended_2027: {
    label: '2027: Loan Ended',
    cls: 'border-amber-400/45 bg-amber-500/20 text-amber-200',
  },
  transfer_confirmed_2027: {
    label: '2027: Transfer Confirmed',
    cls: 'border-purple-400/45 bg-purple-500/20 text-purple-200',
  },
  retiring_2027: {
    label: '2027: Retiring',
    cls: 'border-slate-400/45 bg-slate-500/25 text-slate-200',
  },
  decision_pending_2027: {
    label: '2027: Decision Pending',
    cls: 'border-amber-300/40 bg-amber-400/15 text-amber-100',
  },
};

interface PlayerProfileModalProps {
  player: PlayerRecord;
  club: ClubMeta;
  effectiveOverall?: number;
  slotLabel?: PositionCode;
  onClose: () => void;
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

export const PlayerProfileModal: React.FC<PlayerProfileModalProps> = ({
  player,
  club,
  effectiveOverall,
  slotLabel,
  onClose,
}) => {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const detailed = ensureDetailedAttributes(player);
  const roleMeta = player.role ? PLAYER_ROLES[player.role] : null;
  const prioritySet = new Set(POSITION_PRIORITY_ATTRIBUTES[player.primaryPosition] ?? []);
  const displayOverall = effectiveOverall ?? player.overall;

  const secondaryEntries: Array<{ pos: PositionCode; rating: number }> =
    player.secondaryPositions.map((pos) => ({
      pos,
      rating:
        player.secondaryRatings?.[pos] ??
        calculatePositionOverall(pos, detailed),
    }));

  const crestVisual = {
    clubId: club.id,
    crestShape: club.badge.shape,
    crestPrimary: club.badge.primary,
    crestSecondary: club.badge.secondary,
    crestAccent: club.badge.accent,
    crestPattern: club.badge.pattern,
    crestMonogram: club.badge.monogram,
  };

  return (
    <div
      data-testid="player-profile-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`${player.fullName} full player attributes`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2.5 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[92vh] w-full max-w-[780px] flex-col overflow-hidden rounded-2xl border-2 border-white/20 bg-[#091529] shadow-[0_24px_60px_rgba(0,0,0,0.7)]"
      >
        {/* Top Header Band */}
        <div className="flex items-start justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#0e203d] via-[#0b1931] to-[#0e203d] px-3.5 py-3 sm:px-5 sm:py-4">
          <div className="flex items-start gap-3 min-w-0">
            <TeamCrest
              team="blue"
              visual={crestVisual}
              size={48}
              className="h-11 w-11 sm:h-12 sm:w-12 shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-white/12 px-1.5 py-0.5 font-clock text-xs font-extrabold text-slate-100 tabular-nums">
                  #{player.shirtNumber}
                </span>
                <span className="rounded bg-sky-400/20 border border-sky-400/40 px-1.5 py-0.5 text-[11px] font-extrabold text-sky-200">
                  {player.primaryPosition}
                </span>
                {slotLabel && slotLabel !== player.primaryPosition && (
                  <span className="rounded bg-amber-400/20 border border-amber-400/40 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200">
                    Playing {slotLabel}
                  </span>
                )}
                {roleMeta && (
                  <span
                    data-testid="profile-role-badge"
                    className="rounded bg-emerald-500/20 border border-emerald-400/35 px-2 py-0.5 text-[11px] font-extrabold text-emerald-200"
                  >
                    {roleMeta.name}
                  </span>
                )}
                {player.nextSeasonStatus && (
                  <span
                    data-testid="profile-next-season-status"
                    className={`rounded border px-2 py-0.5 text-[10px] font-extrabold ${
                      NEXT_SEASON_STATUS_BADGE[player.nextSeasonStatus].cls
                    }`}
                  >
                    {NEXT_SEASON_STATUS_BADGE[player.nextSeasonStatus].label}
                  </span>
                )}
              </div>

              <h2
                data-testid="profile-player-name"
                className="mt-1 truncate font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white leading-none"
              >
                {player.fullName}
              </h2>

              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs font-semibold text-slate-300">
                <span className="text-sky-200 font-bold">{club.name}</span>
                <span className="text-white/25">·</span>
                <span>{player.nationality}</span>
                <span className="text-white/25">·</span>
                <span>Age {player.age}</span>
                <span className="text-white/25">·</span>
                <span>{player.preferredFoot} Foot</span>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 shrink-0">
            <div className="flex flex-col items-end">
              <span
                data-testid="profile-overall-badge"
                className={`rounded-xl px-2.5 py-1 font-clock text-2xl sm:text-3xl font-black leading-none tabular-nums shadow ${getRatingColorClass(
                  displayOverall
                )}`}
              >
                {displayOverall}
              </span>
              <span className="mt-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-300">
                {getRatingTierLabel(displayOverall)}
              </span>
            </div>

            <button
              type="button"
              data-testid="close-player-profile-btn"
              aria-label="Close player profile"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/18 bg-white/8 text-slate-200 hover:bg-white/18 hover:text-white transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-3.5 py-3 sm:px-5 sm:py-4 space-y-3.5">
          {/* Role Description + Secondary Position Ratings Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {roleMeta && (
              <div className="rounded-xl border border-white/12 bg-white/[0.04] p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                  <Shield className="h-3.5 w-3.5" />
                  <span>Tactical Role · {roleMeta.name}</span>
                </div>
                <p className="mt-1 text-xs font-medium leading-relaxed text-slate-200">
                  {roleMeta.description}
                </p>
              </div>
            )}

            <div className="rounded-xl border border-white/12 bg-white/[0.04] p-2.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                Position Ratings
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-400/15 px-2 py-1 text-xs font-extrabold text-white">
                  <span className="text-sky-200">{player.primaryPosition}</span>
                  <span className="font-clock tabular-nums">{player.overall}</span>
                </span>
                {secondaryEntries.length > 0 ? (
                  secondaryEntries.map((entry) => (
                    <span
                      key={entry.pos}
                      data-testid={`secondary-rating-${entry.pos}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-black/30 px-2 py-1 text-xs font-bold text-slate-200"
                    >
                      <span className="text-slate-300">{entry.pos}</span>
                      <span className={`font-clock font-black tabular-nums ${getValueTextClass(entry.rating)}`}>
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

          {/* MLS 2026 Squad / 2027 Offseason Status Banner */}
          {player.nextSeasonStatus && (
            <div
              data-testid="profile-mls-2027-card"
              className="rounded-xl border border-amber-400/30 bg-amber-400/[0.08] px-3 py-2 text-xs text-amber-100"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-amber-200">
                  {player.registrationSeason ?? '2026'} MLS Season Squad · {NEXT_SEASON_STATUS_BADGE[player.nextSeasonStatus].label}
                </span>
                {club.conference && (
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-clock text-[10px] font-bold text-slate-200">
                    {club.conference} Conference
                  </span>
                )}
              </div>
              {player.nextSeasonNote && (
                <p className="mt-1 text-[11px] font-medium text-slate-200">
                  {player.nextSeasonNote} (ref. 21 Nov 2026)
                </p>
              )}
            </div>
          )}

          {/* Priority Attributes Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2 text-[11px] font-semibold text-amber-100">
            <span className="flex items-center gap-1.5">
              <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300 shrink-0" />
              <span>
                Priority attributes for <strong className="text-white">{player.primaryPosition}</strong> carry the highest weight in overall rating &amp; match performance.
              </span>
            </span>
          </div>

          {/* Categorized Attribute Breakdown */}
          {detailed.kind === 'goalkeeper' ? (
            <div
              data-testid="gk-attributes-panel"
              className="rounded-xl border border-amber-300/25 bg-[#0d1c34]/95 p-3.5"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <div>
                  <h3 className="font-display text-lg font-extrabold tracking-wider text-amber-300 uppercase">
                    Goalkeeping Attributes (10)
                  </h3>
                  <p className="text-[11px] font-medium text-slate-300">
                    Goalkeepers are rated strictly on goalkeeping traits driving dives, reflexes, claims, 1v1s &amp; distribution.
                  </p>
                </div>
                <span
                  className={`rounded-lg px-2 py-1 font-clock text-lg font-black tabular-nums ${getRatingColorClass(
                    player.overall
                  )}`}
                >
                  {player.overall}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5">
                {GOALKEEPER_ATTRIBUTE_KEYS.map((key) => {
                  const def = ATTRIBUTE_DEFINITIONS[key];
                  const val = detailed[key];
                  const isPriority = prioritySet.has(key);
                  return (
                    <div key={key} title={`${def.definition} — ${def.gameplayEffect}`} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-1.5 font-bold text-slate-100 truncate">
                          {isPriority && (
                            <Star className="h-3 w-3 fill-amber-300 text-amber-300 shrink-0" />
                          )}
                          <span className="truncate">{def.label}</span>
                        </span>
                        <span className={`font-clock font-black tabular-nums ${getValueTextClass(val)}`}>
                          {val}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full ${getBarColorClass(val)}`}
                          style={{ width: `${val}%` }}
                        />
                      </div>
                      <div className="text-[10px] leading-snug text-slate-400">
                        {def.gameplayEffect}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div
              data-testid="outfield-attributes-grid"
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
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
                    data-testid={`attr-group-${group.id}`}
                    className="rounded-xl border border-white/12 bg-[#0d1c34]/95 p-3"
                  >
                    <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                      <h3 className="font-display text-base font-extrabold tracking-wider text-white uppercase">
                        {group.label}
                      </h3>
                      <span
                        className={`rounded px-1.5 py-0.5 font-clock text-sm font-black tabular-nums ${getRatingColorClass(
                          summaryVal
                        )}`}
                      >
                        {summaryVal}
                      </span>
                    </div>

                    <div className="mt-2 space-y-2">
                      {group.keys.map((key) => {
                        const def = ATTRIBUTE_DEFINITIONS[key];
                        const val = detailed[key];
                        const isPriority = prioritySet.has(key);
                        return (
                          <div
                            key={key}
                            title={`${def.definition} — ${def.gameplayEffect}`}
                            className="flex flex-col gap-0.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span
                                className={`flex items-center gap-1 truncate ${
                                  isPriority ? 'font-extrabold text-white' : 'font-semibold text-slate-300'
                                }`}
                              >
                                {isPriority && (
                                  <Star className="h-3 w-3 fill-amber-300 text-amber-300 shrink-0" />
                                )}
                                <span className="truncate">{def.label}</span>
                              </span>
                              <span className={`font-clock font-black tabular-nums ${getValueTextClass(val)}`}>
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
      </div>
    </div>
  );
};

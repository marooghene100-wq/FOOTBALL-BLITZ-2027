import React, { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Award,
  CheckCircle2,
  Crown,
  Globe,
  Lock,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { findOfflineClubById } from '../../data/football/offlineDb';
import { getLeagueById } from '../../data/football/leagues';
import type { LeagueId, PyramidCountryId } from '../../data/football/types';
import {
  getClubSeasonOutcomeFromReport,
  type CountryPyramidSeasonSummary,
  type PlayoffBracketResult,
  type SeasonPyramidResolutionReport,
} from '../../game/footballPyramid';
import type {
  CareerIndividualAwardRecord,
  CareerSeasonHistoryRecord,
  CareerTrophyRecord,
} from '../../game/playerCareerLegacy';
import type {
  AwardCeremonyId,
  SeasonAwardCeremoniesReport,
} from '../../game/playerCareerAwards';

interface EndOfSeasonSummaryModalProps {
  report: SeasonPyramidResolutionReport;
  userClubId: string | null;
  userClubName?: string | null;
  userCountryId?: PyramidCountryId | null;
  completedSeason?: CareerSeasonHistoryRecord | null;
  trophiesWon?: CareerTrophyRecord[];
  individualAwardsWon?: CareerIndividualAwardRecord[];
  ceremoniesReport?: SeasonAwardCeremoniesReport | null;
  onOpenAwardCeremonies?: (ceremonyId?: AwardCeremonyId) => void;
  onClose: () => void;
}

function getClubName(clubId: string): string {
  return findOfflineClubById(clubId)?.name ?? clubId;
}

function getClubShortName(clubId: string): string {
  return findOfflineClubById(clubId)?.shortName ?? clubId;
}

function formatDecidedBy(decidedBy: PlayoffBracketResult['ties'][number]['decidedBy']): string {
  switch (decidedBy) {
    case 'penalties':
      return 'PENS';
    case 'extra_time':
      return 'AET';
    case 'higher_seed':
      return 'HIGHER SEED';
    default:
      return 'FT';
  }
}

function getOutcomeBadge(
  outcome: ReturnType<typeof getClubSeasonOutcomeFromReport>['outcome']
): { label: string; classes: string } {
  switch (outcome) {
    case 'champion':
      return {
        label: 'LEAGUE CHAMPIONS',
        classes: 'border-amber-300/70 bg-amber-400/20 text-amber-200',
      };
    case 'promoted_auto':
      return {
        label: 'AUTOMATIC PROMOTION',
        classes: 'border-emerald-300/70 bg-emerald-500/25 text-emerald-100',
      };
    case 'promoted_playoff':
      return {
        label: 'PLAY-OFF PROMOTION WINNERS',
        classes: 'border-emerald-300/70 bg-emerald-500/25 text-emerald-100',
      };
    case 'relegated_auto':
      return {
        label: 'RELEGATED',
        classes: 'border-rose-400/70 bg-rose-500/25 text-rose-100',
      };
    case 'relegated_playoff':
      return {
        label: 'RELEGATED VIA PLAY-OFF',
        classes: 'border-rose-400/70 bg-rose-500/25 text-rose-100',
      };
    case 'playoff_finalist':
      return {
        label: 'PLAY-OFF CONTENDER',
        classes: 'border-sky-300/60 bg-sky-500/20 text-sky-100',
      };
    default:
      return {
        label: 'DIVISION STATUS RETAINED',
        classes: 'border-sky-300/50 bg-sky-500/20 text-sky-100',
      };
  }
}

export const EndOfSeasonSummaryModal: React.FC<EndOfSeasonSummaryModalProps> = ({
  report,
  userClubId,
  userClubName,
  userCountryId,
  completedSeason,
  trophiesWon = [],
  individualAwardsWon = [],
  ceremoniesReport = null,
  onOpenAwardCeremonies,
  onClose,
}) => {
  const defaultCountryId: PyramidCountryId = useMemo(() => {
    if (userCountryId && report.countries.some((c) => c.countryId === userCountryId)) {
      return userCountryId;
    }
    if (userClubId) {
      const userMovement = report.movements.find((m) => m.clubId === userClubId);
      if (userMovement) return userMovement.countryId;
      for (const country of report.countries) {
        if (
          country.divisions.some(
            (d) =>
              d.championClubId === userClubId ||
              d.standingsTop4.some((r) => r.clubId === userClubId) ||
              d.standingsBottom4.some((r) => r.clubId === userClubId)
          )
        ) {
          return country.countryId;
        }
      }
    }
    return report.countries[0]?.countryId ?? 'england';
  }, [report, userClubId, userCountryId]);

  const [selectedCountryId, setSelectedCountryId] = useState<PyramidCountryId>(defaultCountryId);

  const selectedCountry: CountryPyramidSeasonSummary | undefined = useMemo(
    () =>
      report.countries.find((c) => c.countryId === selectedCountryId) ?? report.countries[0],
    [report.countries, selectedCountryId]
  );

  const userOutcome = useMemo(() => {
    if (!userClubId) return null;
    const prevMove = report.movements.find((m) => m.clubId === userClubId);
    const resolvedLeagueId: LeagueId =
      prevMove?.fromLeagueId ??
      completedSeason?.leagueId ??
      findOfflineClubById(userClubId)?.leagueId ??
      'premier-league';
    return getClubSeasonOutcomeFromReport(report, userClubId, resolvedLeagueId);
  }, [report, userClubId, completedSeason?.leagueId]);

  const totalPromotions = useMemo(
    () =>
      report.movements.filter(
        (m) => m.movementType === 'promoted_auto' || m.movementType === 'promoted_playoff'
      ).length,
    [report.movements]
  );

  const totalRelegations = useMemo(
    () =>
      report.movements.filter(
        (m) =>
          m.movementType === 'relegated_auto' ||
          m.movementType === 'relegated_playoff' ||
          m.movementType === 'relegated_reserve_rule'
      ).length,
    [report.movements]
  );

  const userNextLeagueName = userOutcome?.nextLeagueId
    ? getLeagueById(userOutcome.nextLeagueId)?.name
    : completedSeason?.nextSeasonLeagueName ?? null;

  const userOutcomeBadge = userOutcome ? getOutcomeBadge(userOutcome.outcome) : null;

  return (
    <div
      data-testid="end-of-season-summary-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2 sm:p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`End of Season ${report.seasonLabel} Pyramid Summary`}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[24px] border-[3px] border-white/85 bg-[#0b182e] shadow-[0_24px_64px_rgba(2,8,20,0.85)] ring-2 ring-[#2563eb]/55">
        {/* Top Broadcast Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6"
          style={{
            background: 'linear-gradient(180deg, #2b8dff 0%, #0f56d4 100%)',
            borderBottom: '2px solid rgba(11, 25, 52, 0.6)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/60 bg-amber-400/20">
              <Trophy className="h-5 w-5 text-amber-200" />
            </div>
            <div className="min-w-0">
              <h2
                className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none truncate"
                style={{ textShadow: '0 2px 0 #0a2658' }}
              >
                END OF SEASON {report.seasonLabel} · PYRAMID SUMMARY
              </h2>
              <p className="mt-1 text-[11px] sm:text-xs font-bold text-sky-100 tabular-nums">
                {report.countries.length} Football Nations · {totalPromotions} Promotions ·{' '}
                {totalRelegations} Relegations · Entering {report.nextSeasonLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="eos-close-btn"
            onClick={onClose}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl border-2 border-white/40 bg-[#091529]/90 px-3.5 py-1.5 font-display text-sm font-extrabold uppercase tracking-wider text-white hover:bg-[#102342] cursor-pointer"
          >
            <X className="h-4 w-4 text-sky-300" />
            <span>Continue to {report.nextSeasonLabel}</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4">
          {/* User Club Season Verdict Card */}
          {userClubId && (
            <div
              data-testid="eos-user-club-verdict"
              className="rounded-2xl border-2 border-sky-400/45 bg-gradient-to-r from-[#102446] via-[#0d1c34] to-[#0b172c] p-4 shadow-lg"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-widest text-sky-300">
                      YOUR CLUB VERDICT · {report.seasonLabel}
                    </span>
                    {userOutcomeBadge && (
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${userOutcomeBadge.classes}`}
                      >
                        {userOutcomeBadge.label}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                    {userClubName ?? getClubName(userClubId)}
                    {completedSeason?.finalLeaguePosition ? (
                      <span className="ml-2 font-clock text-base font-black text-amber-300 tabular-nums">
                        #{completedSeason.finalLeaguePosition}
                      </span>
                    ) : null}
                  </h3>
                  <p className="text-xs sm:text-sm font-semibold text-slate-200">
                    {userOutcome?.summary ??
                      completedSeason?.promotionRelegationNote ??
                      `Completed Season ${report.seasonLabel}.`}
                  </p>
                </div>

                {userNextLeagueName && (
                  <div className="rounded-xl border border-white/15 bg-[#081326] px-3.5 py-2 text-right">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      {report.nextSeasonLabel} Division
                    </div>
                    <div className="font-display text-base font-extrabold text-emerald-300">
                      {userNextLeagueName}
                    </div>
                  </div>
                )}
              </div>

              {(trophiesWon.length > 0 || individualAwardsWon.length > 0) && (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-3">
                  {trophiesWon.map((t) => (
                    <span
                      key={t.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 text-xs font-extrabold text-amber-200"
                    >
                      <Crown className="h-3.5 w-3.5 text-amber-300" />
                      {t.trophyName}
                    </span>
                  ))}
                  {individualAwardsWon.map((a) => (
                    <span
                      key={a.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/15 px-2.5 py-1 text-xs font-extrabold text-sky-200"
                    >
                      <Award className="h-3.5 w-3.5 text-sky-300" />
                      {a.awardName}
                    </span>
                  ))}
                </div>
              )}

              {ceremoniesReport && onOpenAwardCeremonies && (
                <div
                  data-testid="eos-ceremonies-banner"
                  className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/45 bg-amber-500/10 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                      END-OF-SEASON GALA NIGHTS · {ceremoniesReport.invitedCeremonyIds.length}/5 INVITATIONS
                    </div>
                    <p className="text-xs font-bold text-slate-200">
                      {ceremoniesReport.totalNominations > 0
                        ? `Shortlisted in ${ceremoniesReport.totalNominations} category nomination(s) across 5 official ceremonies.`
                        : 'Attend invited galas or watch live results from all 5 official end-of-season ceremonies.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="eos-open-ceremonies-btn"
                    onClick={() => onOpenAwardCeremonies()}
                    className="min-h-[44px] shrink-0 rounded-xl bg-amber-400 px-4 py-2 font-display text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-300 cursor-pointer"
                  >
                    Enter Award Ceremonies (5 Galas)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Country Selector Strip */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
              <Globe className="h-3.5 w-3.5 text-sky-300" />
              <span>Select National Pyramid</span>
            </div>
            <div
              role="tablist"
              aria-label="National football pyramids"
              className="flex gap-1.5 overflow-x-auto pb-1"
            >
              {report.countries.map((c) => {
                const active = c.countryId === selectedCountry?.countryId;
                return (
                  <button
                    key={c.countryId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`eos-country-tab-${c.countryId}`}
                    onClick={() => setSelectedCountryId(c.countryId)}
                    className={`min-h-[40px] shrink-0 rounded-xl border px-3 py-1.5 text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'border-sky-300 bg-sky-500/25 text-white'
                        : 'border-white/14 bg-[#081326] text-slate-300 hover:border-white/30'
                    }`}
                  >
                    {c.countryName}
                    <span className="ml-1.5 text-[10px] font-bold text-slate-400">
                      {c.isClosed ? 'Closed' : `${c.divisions.length}T`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Country Breakdown */}
          {selectedCountry && (
            <div data-testid={`eos-country-panel-${selectedCountry.countryId}`} className="space-y-4">
              {/* Country Banner */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/14 bg-[#091529] px-4 py-3">
                <div>
                  <h3 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-wider text-white">
                    {selectedCountry.countryName} Football Pyramid · {report.seasonLabel}
                  </h3>
                  <p className="text-xs font-semibold text-slate-300">
                    {selectedCountry.isClosed
                      ? 'Closed single-tier franchise league — zero automatic promotion or relegation.'
                      : `${selectedCountry.divisions.length} connected divisions · ${selectedCountry.movements.length} club division movements resolved.`}
                  </p>
                </div>
                {selectedCountry.isClosed && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-200">
                    <Lock className="h-3.5 w-3.5" />
                    Closed League (No Pro/Rel)
                  </span>
                )}
              </div>

              {/* Country Notes */}
              {selectedCountry.notes.length > 0 && (
                <div className="rounded-2xl border border-sky-400/25 bg-sky-500/10 px-4 py-2.5 text-xs font-semibold text-sky-100 space-y-1">
                  {selectedCountry.notes.map((note, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <Sparkles className="h-3.5 w-3.5 text-sky-300 shrink-0 mt-0.5" />
                      <span>{note}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Division Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {selectedCountry.divisions.map((div) => (
                  <div
                    key={div.leagueId}
                    data-testid={`eos-division-${div.leagueId}`}
                    className="rounded-2xl border border-white/15 bg-[#091529] p-3.5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-widest text-sky-300">
                          Tier {div.tier} {div.isClosed ? '· Closed League' : ''}
                        </span>
                        <h4 className="font-display text-lg font-extrabold text-white leading-tight">
                          {div.leagueName}
                        </h4>
                      </div>
                      <div className="rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-right">
                        <div className="text-[9px] font-black uppercase tracking-wider text-amber-300">
                          Champions
                        </div>
                        <div className="text-xs font-extrabold text-white">
                          {div.championClubName}{' '}
                          <span className="font-clock text-amber-200 tabular-nums">
                            ({div.championPoints} pts)
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Promoted / Relegated / Survivor pills */}
                    <div className="space-y-2 text-xs">
                      {div.autoPromotedClubIds.length > 0 && (
                        <div className="flex items-start gap-2">
                          <ArrowUpCircle className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-extrabold text-emerald-300">Auto Promoted: </span>
                            <span className="font-semibold text-slate-100">
                              {div.autoPromotedClubIds.map(getClubName).join(', ')}
                            </span>
                          </div>
                        </div>
                      )}

                      {div.playoffPromotedClubIds.length > 0 && (
                        <div className="flex items-start gap-2">
                          <Trophy className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-extrabold text-amber-200">Play-off Promoted: </span>
                            <span className="font-semibold text-slate-100">
                              {div.playoffPromotedClubIds.map(getClubName).join(', ')}
                            </span>
                          </div>
                        </div>
                      )}

                      {div.autoRelegatedClubIds.length > 0 && (
                        <div className="flex items-start gap-2">
                          <ArrowDownCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-extrabold text-rose-300">Relegated: </span>
                            <span className="font-semibold text-slate-200">
                              {div.autoRelegatedClubIds.map(getClubName).join(', ')}
                            </span>
                          </div>
                        </div>
                      )}

                      {div.playoffRelegatedClubIds.length > 0 && (
                        <div className="flex items-start gap-2">
                          <ArrowDownCircle className="h-4 w-4 text-orange-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-extrabold text-orange-300">
                              Relegated (Play-off / Rule):{' '}
                            </span>
                            <span className="font-semibold text-slate-200">
                              {div.playoffRelegatedClubIds.map(getClubName).join(', ')}
                            </span>
                          </div>
                        </div>
                      )}

                      {div.narrowSurvivorClubName && (
                        <div className="flex items-start gap-2">
                          <Shield className="h-4 w-4 text-sky-300 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-extrabold text-sky-200">Narrow Survivor: </span>
                            <span className="font-semibold text-slate-200">
                              {div.narrowSurvivorClubName}
                              {div.narrowSurvivorMarginPts != null
                                ? ` (+${div.narrowSurvivorMarginPts} pts above drop)`
                                : ''}
                            </span>
                          </div>
                        </div>
                      )}

                      {div.bottomExternalDangerClubIds.length > 0 && (
                        <div className="rounded-lg border border-white/10 bg-[#0d1c34]/80 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300">
                          Relegation Danger Zone:{' '}
                          <span className="text-slate-100">
                            {div.bottomExternalDangerClubIds.map(getClubName).join(', ')}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Mini Top 4 & Bottom 4 Snapshot */}
                    <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-2 text-[11px]">
                      <div>
                        <div className="font-extrabold uppercase tracking-wider text-emerald-300 mb-1">
                          Top 4
                        </div>
                        <div className="space-y-0.5">
                          {div.standingsTop4.map((row) => (
                            <div
                              key={row.clubId}
                              className="flex items-center justify-between gap-1 text-slate-200"
                            >
                              <span className="truncate">
                                <span className="font-clock text-slate-400 mr-1">{row.position}.</span>
                                {row.clubName}
                              </span>
                              <span className="font-clock font-bold text-amber-200 tabular-nums">
                                {row.points}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="font-extrabold uppercase tracking-wider text-rose-300 mb-1">
                          Bottom 4
                        </div>
                        <div className="space-y-0.5">
                          {div.standingsBottom4.map((row) => (
                            <div
                              key={row.clubId}
                              className="flex items-center justify-between gap-1 text-slate-300"
                            >
                              <span className="truncate">
                                <span className="font-clock text-slate-500 mr-1">{row.position}.</span>
                                {row.clubName}
                              </span>
                              <span className="font-clock font-bold text-slate-300 tabular-nums">
                                {row.points}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Play-off Brackets Section */}
              {selectedCountry.playoffs.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-200">
                    <Swords className="h-4 w-4 text-amber-300" />
                    <span>Promotion &amp; Relegation Play-Off Brackets</span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {selectedCountry.playoffs.map((bracket) => (
                      <div
                        key={bracket.bracketId}
                        data-testid={`eos-playoff-${bracket.bracketId}`}
                        className="rounded-2xl border border-amber-400/30 bg-[#091529] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2">
                          <div>
                            <h4 className="font-display text-base font-extrabold text-white">
                              {bracket.title}
                            </h4>
                            <p className="text-[11px] font-semibold text-slate-400">
                              {bracket.formatNote}
                            </p>
                          </div>
                          {bracket.winnerClubIds.length > 0 && (
                            <span className="shrink-0 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black uppercase text-emerald-200">
                              Winner: {bracket.winnerClubIds.map(getClubShortName).join(', ')}
                            </span>
                          )}
                        </div>

                        {bracket.bypassedReason && (
                          <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-100">
                            {bracket.bypassedReason}
                          </div>
                        )}

                        {bracket.periodWinners && bracket.periodWinners.length > 0 && (
                          <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-100 space-y-0.5">
                            <div className="font-extrabold uppercase tracking-wider text-sky-300">
                              Period Champions (Periodetitels)
                            </div>
                            {bracket.periodWinners.map((pw) => (
                              <div key={pw.period} className="flex justify-between gap-2">
                                <span>
                                  Period {pw.period} ({pw.rounds})
                                </span>
                                <span className="font-bold text-white">{pw.clubName}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {bracket.ties.length > 0 && (
                          <div className="space-y-1.5">
                            {bracket.ties.map((tie) => (
                              <div
                                key={tie.tieId}
                                className="rounded-xl border border-white/10 bg-[#0d1c34]/85 px-3 py-2 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                                  <span>{tie.roundName}</span>
                                  <span className="text-sky-300">
                                    {formatDecidedBy(tie.decidedBy)}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`truncate font-bold ${
                                      tie.winnerClubId === tie.homeSeedClubId
                                        ? 'text-emerald-300'
                                        : 'text-slate-300'
                                    }`}
                                  >
                                    {getClubName(tie.homeSeedClubId)}
                                  </span>
                                  <span className="font-clock text-sm font-black text-white tabular-nums shrink-0">
                                    {tie.aggregateHomeSeed} – {tie.aggregateAwaySeed}
                                  </span>
                                  <span
                                    className={`truncate font-bold text-right ${
                                      tie.winnerClubId === tie.awaySeedClubId
                                        ? 'text-emerald-300'
                                        : 'text-slate-300'
                                    }`}
                                  >
                                    {getClubName(tie.awaySeedClubId)}
                                  </span>
                                </div>
                                {tie.legs.length > 1 && (
                                  <div className="mt-1 flex flex-wrap gap-2 text-[10px] font-semibold text-slate-400 tabular-nums">
                                    {tie.legs.map((leg) => (
                                      <span key={leg.leg}>
                                        L{leg.leg}: {getClubShortName(leg.homeClubId)}{' '}
                                        {leg.homeGoals}-{leg.awayGoals}{' '}
                                        {getClubShortName(leg.awayClubId)}
                                        {leg.penalties
                                          ? ` (${leg.penalties.home}-${leg.penalties.away}p)`
                                          : ''}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Next Season Division Changes List */}
              {selectedCountry.movements.length > 0 && (
                <div className="rounded-2xl border border-white/14 bg-[#091529] p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-sky-300">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span>Confirmed {report.nextSeasonLabel} Division Changes</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {selectedCountry.movements.map((mv) => {
                      const isPromo =
                        mv.movementType === 'promoted_auto' ||
                        mv.movementType === 'promoted_playoff';
                      const fromName = getLeagueById(mv.fromLeagueId)?.name ?? mv.fromLeagueId;
                      const toName = getLeagueById(mv.toLeagueId)?.name ?? mv.toLeagueId;
                      return (
                        <div
                          key={`${mv.clubId}-${mv.fromLeagueId}-${mv.toLeagueId}`}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                            isPromo
                              ? 'border-emerald-400/35 bg-emerald-500/10'
                              : 'border-rose-400/35 bg-rose-500/10'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-extrabold text-white truncate">{mv.clubName}</div>
                            <div className="text-[11px] font-semibold text-slate-300 truncate">
                              {fromName} → {toName}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-black uppercase ${
                              isPromo
                                ? 'bg-emerald-500/25 text-emerald-200'
                                : 'bg-rose-500/25 text-rose-200'
                            }`}
                          >
                            {isPromo ? 'UP' : 'DOWN'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

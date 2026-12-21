import React, { useMemo } from 'react';
import { ArrowRight, CheckCircle2, Circle, Film, Trophy } from 'lucide-react';
import type { ClubMeta } from '../../data/football/types';
import { clubToVisualMeta, realClubToClubDefinition } from '../../game/clubs';
import type { CareerPositionCode, PlayerCareerSave } from '../../game/playerCareer';
import {
  getMatchRatingBadgeClass,
  getRelevantPostMatchStats,
  type CareerMatchObjective,
  type PlayerCareerMatchStats,
} from '../../game/playerCareerMatch';
import { TeamCrest } from '../TeamCrest';
import { CreatedPlayerAvatar } from './ExhibitionCardArtwork';
import { StadiumMenuBackdrop } from './StadiumMenuBackdrop';

export interface PlayerCareerPostMatchReport {
  club: ClubMeta;
  opponent: ClubMeta;
  homeScore: number;
  awayScore: number;
  position: CareerPositionCode;
  stats: PlayerCareerMatchStats;
  rating: number;
  objectives: CareerMatchObjective[];
  overallDelta?: number;
}

interface PlayerCareerPostMatchProps {
  save: PlayerCareerSave;
  report: PlayerCareerPostMatchReport;
  onContinueToDashboard: () => void;
  onOpenHighlights?: () => void;
}

function getRatingSummaryLabel(rating: number): string {
  if (rating >= 9.0) return 'Man of the Match Display';
  if (rating >= 8.0) return 'Outstanding Performance';
  if (rating >= 7.2) return 'Strong Performance';
  if (rating >= 6.4) return 'Solid Shift';
  if (rating >= 5.6) return 'Mixed Outing';
  return 'Tough Matchday';
}

export const PlayerCareerPostMatch: React.FC<PlayerCareerPostMatchProps> = ({
  save,
  report,
  onContinueToDashboard,
  onOpenHighlights,
}) => {
  const player = save.player;
  const clubVisual = useMemo(
    () => clubToVisualMeta(realClubToClubDefinition(report.club), 'home'),
    [report.club]
  );
  const oppVisual = useMemo(
    () => clubToVisualMeta(realClubToClubDefinition(report.opponent), 'home'),
    [report.opponent]
  );

  const relevantStats = useMemo(
    () => getRelevantPostMatchStats(report.position, report.stats),
    [report.position, report.stats]
  );

  const completedCount = report.objectives.filter((o) => o.completed).length;

  const outcome =
    report.homeScore > report.awayScore
      ? { label: 'FULL TIME · VICTORY', accent: 'text-emerald-300' }
      : report.homeScore < report.awayScore
        ? { label: 'FULL TIME · DEFEAT', accent: 'text-rose-300' }
        : { label: 'FULL TIME · DRAW', accent: 'text-amber-300' };

  return (
    <div
      data-testid="player-career-postmatch"
      className="absolute inset-0 z-30 flex flex-col overflow-hidden"
    >
      <StadiumMenuBackdrop />

      <div className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="mx-auto flex min-h-full w-full max-w-[960px] flex-col justify-between gap-4 px-3 py-4 sm:px-6 sm:py-6">
          {/* Result Header Card */}
          <section className="overflow-hidden rounded-[22px] border-[3px] border-white/90 bg-[#0d1c34]/96 shadow-[0_20px_50px_rgba(4,12,28,0.75)] ring-2 ring-[#2563eb]/60">
            <div
              className="px-4 py-3 sm:px-6 text-center"
              style={{
                background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
              }}
            >
              <span className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-[0.16em] text-sky-100">
                POST-MATCH PERFORMANCE REPORT
              </span>
              <h1
                className={`mt-0.5 font-display text-2xl sm:text-3xl font-extrabold tracking-wider ${outcome.accent}`}
                style={{ textShadow: '0 2px 0 #0a2658' }}
              >
                {outcome.label}
              </h1>
            </div>

            <div className="p-4 sm:p-6 space-y-5">
              {/* Scoreboard Strip */}
              <div className="grid grid-cols-3 items-center gap-2 rounded-2xl border border-white/14 bg-[#091529] px-3 py-4 sm:px-6">
                <div className="flex flex-col sm:flex-row items-center justify-end gap-2 sm:gap-3 text-center sm:text-right">
                  <span className="font-display text-lg sm:text-2xl font-extrabold text-white leading-tight order-2 sm:order-1">
                    {report.club.shortName}
                  </span>
                  <TeamCrest
                    team="blue"
                    visual={clubVisual}
                    size={48}
                    className="shrink-0 order-1 sm:order-2"
                  />
                </div>

                <div className="text-center">
                  <span
                    data-testid="pc-postmatch-score"
                    className="font-clock text-4xl sm:text-5xl font-black tracking-tight text-white tabular-nums"
                  >
                    {report.homeScore} – {report.awayScore}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-start gap-2 sm:gap-3 text-center sm:text-left">
                  <TeamCrest team="red" visual={oppVisual} size={48} className="shrink-0" />
                  <span className="font-display text-lg sm:text-2xl font-extrabold text-white leading-tight">
                    {report.opponent.shortName}
                  </span>
                </div>
              </div>

              {/* Individual Performance Rating Hero */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl border border-sky-400/30 bg-[#091529] p-4">
                <div className="flex items-center gap-3.5">
                  <div className="rounded-xl border border-white/12 bg-gradient-to-b from-[#13294b] to-[#0a1830] p-1 shrink-0">
                    <CreatedPlayerAvatar
                      shirtNumber={player.shirtNumber}
                      skinTone={player.skinTone}
                      hairColor={player.hairColor}
                      isGoalkeeper={report.position === 'GK'}
                      heightCm={player.heightCm ?? 180}
                      className="h-[82px] w-[82px]"
                    />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-sky-400/20 border border-sky-400/40 px-2 py-0.5 text-xs font-extrabold text-sky-200">
                        {report.position}
                      </span>
                      <span className="text-xs font-bold text-slate-300 tabular-nums">
                        {report.stats.minutesPlayed}&apos; Played ·{' '}
                        {report.stats.startedMatch
                          ? 'Starter'
                          : report.stats.subbedOnMinute > 0
                            ? `Sub from ${report.stats.subbedOnMinute}'`
                            : 'Unused Sub'}
                        {report.stats.subbedOffMinute
                          ? ` · Subbed Off ${report.stats.subbedOffMinute}'`
                          : ''}
                      </span>
                    </div>
                    <h2 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight">
                      {player.fullName}
                    </h2>
                    <p className="text-xs font-bold text-amber-300">
                      {getRatingSummaryLabel(report.rating)}
                      {report.stats.subbedOffReason
                        ? ` · ${
                            report.stats.subbedOffReason === 'managed_minutes'
                              ? 'Managed Return Minutes'
                              : report.stats.subbedOffReason === 'poor_performance'
                                ? 'Tactical / Performance'
                                : report.stats.subbedOffReason === 'fatigue'
                                  ? 'Fatigue Management'
                                  : report.stats.subbedOffReason === 'injury'
                                    ? 'Injury Precaution'
                                    : 'Tactical Change'
                          }`
                        : ''}
                    </p>
                    {report.stats.injurySustained && (
                      <p
                        data-testid="pc-postmatch-injury-note"
                        className="mt-1 inline-block rounded border border-rose-400/55 bg-rose-500/20 px-2 py-0.5 text-[11px] font-extrabold text-rose-200"
                      >
                        Medical Report: {report.stats.injurySustained.label} ({report.stats.injurySustained.severity.toUpperCase()}) · Est. {report.stats.injurySustained.estimatedDaysTotal}d recovery
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-center shrink-0">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                    Match Rating
                  </span>
                  <span
                    data-testid="pc-postmatch-rating"
                    className={`rounded-2xl border-2 px-5 py-2 font-clock text-4xl font-black leading-none tabular-nums ${getMatchRatingBadgeClass(
                      report.rating
                    )}`}
                  >
                    {report.rating.toFixed(1)}
                  </span>
                </div>
              </div>

              {/* Post-Match Condition & Development Strip */}
              <div
                data-testid="pc-postmatch-condition-strip"
                className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-2xl border border-white/14 bg-[#091529] p-3.5"
              >
                <div className="rounded-xl border border-white/8 bg-[#0e1f3a] px-3 py-2">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                    Current OVR / POT
                  </span>
                  <span className="font-clock text-lg font-black text-white tabular-nums">
                    {player.overall}{' '}
                    <span className="text-amber-300">/ {save.development?.potential ?? player.overall}</span>
                    {typeof report.overallDelta === 'number' && report.overallDelta !== 0 && (
                      <span
                        data-testid="pc-postmatch-ovr-delta"
                        className={`ml-1.5 text-xs font-extrabold ${
                          report.overallDelta < 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {report.overallDelta > 0 ? `+${report.overallDelta}` : report.overallDelta}
                      </span>
                    )}
                  </span>
                </div>
                <div className="rounded-xl border border-white/8 bg-[#0e1f3a] px-3 py-2">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                    Post-Match Fitness
                  </span>
                  <span
                    data-testid="pc-postmatch-fitness"
                    className="font-clock text-lg font-black text-emerald-300 tabular-nums"
                  >
                    {save.development?.fitness ?? 100}%
                  </span>
                </div>
                <div className="rounded-xl border border-white/8 bg-[#0e1f3a] px-3 py-2">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                    Match Fatigue
                  </span>
                  <span
                    data-testid="pc-postmatch-fatigue"
                    className="font-clock text-lg font-black text-amber-300 tabular-nums"
                  >
                    {save.development?.fatigue ?? 0}%
                  </span>
                </div>
                <div className="rounded-xl border border-white/8 bg-[#0e1f3a] px-3 py-2">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                    Match Sharpness
                  </span>
                  <span
                    data-testid="pc-postmatch-sharpness"
                    className="font-clock text-lg font-black text-sky-300 tabular-nums"
                  >
                    {save.development?.condition?.matchSharpness ?? 78}%
                  </span>
                </div>
              </div>

              {/* Position-Relevant Statistics & Objectives */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Position-Relevant Stats */}
                <div
                  data-testid="pc-postmatch-stats"
                  className="rounded-2xl border border-white/14 bg-[#091529] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <h3 className="font-display text-lg font-extrabold tracking-wider text-white">
                      {report.position} PERFORMANCE STATS
                    </h3>
                    <span className="text-[11px] font-bold text-slate-400">Position Focus</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {relevantStats.map((row) => (
                      <div
                        key={row.id}
                        className={`rounded-xl border px-3 py-2 ${
                          row.highlight
                            ? 'border-emerald-400/40 bg-emerald-500/12'
                            : 'border-white/8 bg-[#0e1f3a]'
                        }`}
                      >
                        <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                          {row.label}
                        </span>
                        <span
                          className={`font-clock text-xl font-black tabular-nums ${
                            row.highlight ? 'text-emerald-300' : 'text-white'
                          }`}
                        >
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Match Objectives Checklist */}
                <div
                  data-testid="pc-postmatch-objectives"
                  className="rounded-2xl border border-white/14 bg-[#091529] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <div className="flex items-center gap-1.5">
                      <Trophy className="h-4 w-4 text-amber-300" />
                      <h3 className="font-display text-lg font-extrabold tracking-wider text-white">
                        MATCH OBJECTIVES
                      </h3>
                    </div>
                    <span className="rounded bg-white/10 px-2 py-0.5 font-clock text-xs font-black text-sky-200 tabular-nums">
                      {completedCount} / {report.objectives.length}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {report.objectives.map((obj) => (
                      <div
                        key={obj.id}
                        className={`flex items-start justify-between gap-2.5 rounded-xl border px-3 py-2.5 ${
                          obj.completed
                            ? 'border-emerald-400/45 bg-emerald-500/12'
                            : 'border-white/10 bg-[#0e1f3a]'
                        }`}
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          {obj.completed ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0 mt-0.5" />
                          ) : (
                            <Circle className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-white leading-tight">
                              {obj.title}
                            </p>
                            <p className="text-[11px] font-semibold text-slate-400">
                              {obj.description}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 font-clock text-xs font-black tabular-nums ${
                            obj.completed
                              ? 'bg-emerald-400/20 text-emerald-200'
                              : 'bg-white/10 text-slate-300'
                          }`}
                        >
                          {obj.current} / {obj.target}
                          {obj.unit ?? ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Continue & Highlights CTAs */}
              <div className="flex flex-col sm:flex-row gap-3">
                {onOpenHighlights && (
                  <button
                    type="button"
                    data-testid="pc-postmatch-highlights-btn"
                    onClick={onOpenHighlights}
                    className="flex min-h-[56px] sm:w-auto items-center justify-center gap-2 rounded-xl border-2 border-amber-400/45 bg-amber-400/14 hover:bg-amber-400/22 px-5 py-3 font-display text-xl font-extrabold tracking-wider text-amber-200 cursor-pointer"
                  >
                    <Film className="h-5 w-5 shrink-0" />
                    <span>HIGHLIGHTS</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="pc-postmatch-continue-btn"
                  onClick={onContinueToDashboard}
                  className="flex min-h-[56px] flex-1 items-center justify-center gap-2.5 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-6 py-3 font-display text-2xl sm:text-[28px] font-extrabold tracking-wider text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.55),0_4px_0_#0b4512,0_8px_18px_rgba(0,0,0,0.35)] hover:brightness-105 active:translate-y-0.5 transition-transform cursor-pointer"
                  style={{ textShadow: '0 2px 0 #0a4410' }}
                >
                  <span>CONTINUE TO CAREER HUB</span>
                  <ArrowRight className="h-6 w-6 shrink-0" />
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

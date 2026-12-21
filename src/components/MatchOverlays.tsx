import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, Bookmark, Check, Film, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import {
  GOAL_CELEBRATION_CATALOG,
  type GoalCelebrationId,
} from '../game/celebrations';
import {
  GRAPHICS_PRESET_ORDER,
  useGraphicsSettings,
  type GraphicsPresetId,
} from '../game/graphicsSettings';
import type { AppScreen, HudSnapshot, TeamStats } from '../game/types';
import { ExhibitionSubsPanel } from './ExhibitionSubsPanel';
import { TeamCrest } from './TeamCrest';

interface MatchOverlaysProps {
  screen: AppScreen;
  hud: HudSnapshot;
  compact?: boolean;
  onResume: () => void;
  onRestart: () => void;
  onStartSecondHalf: () => void;
  onStartExtraTime?: () => void;
  onStartExtraTimeSecondHalf?: () => void;
  onReturnTitle: () => void;
  onTriggerCelebration?: (celebrationId: GoalCelebrationId) => void;
  onSkipCelebration?: () => void;
  onSkipReplay?: () => void;
  onToggleReplayPause?: () => void;
  onRestartReplay?: () => void;
  onSetReplaySpeed?: (speed: number) => void;
  onSaveHighlight?: () => void;
  onOpenHighlights?: () => void;
  onMakeSubstitution?: (
    playerOutId: string,
    benchIndex: number
  ) => { ok: boolean; status: 'applied' | 'queued' | 'error'; message?: string };
  onCancelSubstitution?: (pendingId: string) => void;
}

function getPossessionPercents(blue: TeamStats, red: TeamStats): [number, number] {
  const total = blue.possessionTime + red.possessionTime;
  if (total < 0.1) return [50, 50];
  const bluePct = Math.round((blue.possessionTime / total) * 100);
  return [bluePct, 100 - bluePct];
}

function getPassAccuracy(s: TeamStats): string {
  if (s.passesAttempted === 0) return '—';
  const pct = Math.min(100, Math.round((s.passesCompleted / s.passesAttempted) * 100));
  return `${pct}%`;
}

const StatComparisonTable: React.FC<{
  blue: TeamStats;
  red: TeamStats;
  compact?: boolean;
}> = ({ blue, red, compact = false }) => {
  const [bluePoss, redPoss] = getPossessionPercents(blue, red);

  const rows = [
    { label: 'Possession', bVal: `${bluePoss}%`, rVal: `${redPoss}%`, bNum: bluePoss, rNum: redPoss },
    { label: 'Shots', bVal: String(blue.shots), rVal: String(red.shots), bNum: blue.shots, rNum: red.shots },
    {
      label: 'Shots on Target',
      bVal: String(blue.shotsOnTarget),
      rVal: String(red.shotsOnTarget),
      bNum: blue.shotsOnTarget,
      rNum: red.shotsOnTarget,
    },
    { label: 'Corners', bVal: String(blue.corners), rVal: String(red.corners), bNum: blue.corners, rNum: red.corners },
    {
      label: 'Passes (Accuracy)',
      bVal: `${blue.passesAttempted} (${getPassAccuracy(blue)})`,
      rVal: `${red.passesAttempted} (${getPassAccuracy(red)})`,
      bNum: blue.passesAttempted,
      rNum: red.passesAttempted,
    },
    { label: 'Tackles Won', bVal: String(blue.tackles), rVal: String(red.tackles), bNum: blue.tackles, rNum: red.tackles },
    { label: 'Goalkeeper Saves', bVal: String(blue.saves), rVal: String(red.saves), bNum: blue.saves, rNum: red.saves },
    { label: 'Fouls', bVal: String(blue.fouls), rVal: String(red.fouls), bNum: blue.fouls, rNum: red.fouls },
    {
      label: 'Offsides',
      bVal: String(blue.offsides ?? 0),
      rVal: String(red.offsides ?? 0),
      bNum: blue.offsides ?? 0,
      rNum: red.offsides ?? 0,
    },
    {
      label: 'Cards (Y / R)',
      bVal: `${blue.yellowCards} / ${blue.redCards}`,
      rVal: `${red.yellowCards} / ${red.redCards}`,
      bNum: blue.yellowCards + blue.redCards * 2,
      rNum: red.yellowCards + red.redCards * 2,
    },
  ];

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
      {rows.map((row) => {
        const sum = row.bNum + row.rNum;
        const blueRatio = sum === 0 ? 50 : Math.round((row.bNum / sum) * 100);
        return (
          <div key={row.label} className={compact ? 'space-y-0.5' : 'space-y-1'}>
            <div
              className={`flex items-center justify-between font-semibold tabular-nums ${
                compact ? 'text-[11px]' : 'text-xs sm:text-sm'
              }`}
            >
              <span className="text-sky-300">{row.bVal}</span>
              <span className="text-slate-300 font-medium">{row.label}</span>
              <span className="text-red-300">{row.rVal}</span>
            </div>
            <div className={`flex w-full overflow-hidden rounded-full bg-white/10 ${compact ? 'h-1' : 'h-1.5'}`}>
              <div className="bg-sky-400" style={{ width: `${blueRatio}%` }} />
              <div className="bg-red-500" style={{ width: `${100 - blueRatio}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const MatchOverlays: React.FC<MatchOverlaysProps> = ({
  screen,
  hud,
  compact = false,
  onResume,
  onRestart,
  onStartSecondHalf,
  onStartExtraTime,
  onStartExtraTimeSecondHalf,
  onReturnTitle,
  onTriggerCelebration,
  onSkipCelebration,
  onSkipReplay,
  onToggleReplayPause,
  onRestartReplay,
  onSetReplaySpeed,
  onSaveHighlight,
  onOpenHighlights,
  onMakeSubstitution,
  onCancelSubstitution,
}) => {
  const { settings: gfxSettings, setPreset: setGfxPreset } = useGraphicsSettings();
  const [subsOpen, setSubsOpen] = useState(false);

  useEffect(() => {
    setSubsOpen(false);
  }, [screen, hud.phase]);

  // Menu & Player Career screens are handled by modular menu components.
  if (screen !== 'playing' && screen !== 'paused' && screen !== 'gameover') {
    return null;
  }
  const isCareerMatch = Boolean(hud.playerCareer);
  const canShowExhibitionSubs = !isCareerMatch && Boolean(hud.manualSubs?.enabled);
  const pendingSubsCount = hud.manualSubs?.pending.length ?? 0;
  const subsBtnLabel = `SUBS (${(hud.manualSubs?.subsUsed ?? 0) + pendingSubsCount}/${hud.manualSubs?.maxSubs ?? 5})`;
  const exitLabel = isCareerMatch ? 'Career Hub' : 'Main Menu';

  // 2. BRIEF KICKOFF CALLOUT
  if (screen === 'playing' && hud.phase === 'KICKOFF') {
    const kickoffHeading =
      hud.extraTimePeriod === 1
        ? 'EXTRA TIME · 1ST HALF'
        : hud.extraTimePeriod === 2
          ? 'EXTRA TIME · 2ND HALF'
          : hud.half === 2 && hud.minute === 45
            ? 'SECOND HALF'
            : 'KICK OFF';
    return (
      <div className="pointer-events-none absolute inset-0 z-25 flex items-center justify-center">
        <div className="rounded-lg border border-white/25 bg-[#0e1724]/88 px-7 py-3 text-center shadow-2xl">
          <div className="font-display text-3xl sm:text-5xl font-extrabold tracking-wider text-white">
            {kickoffHeading}
          </div>
        </div>
      </div>
    );
  }

  // 3. GOAL CELEBRATION BANNER + 6-SECOND INTERACTIVE CELEBRATION PICKER & SKIP
  if (screen === 'playing' && hud.phase === 'GOAL_CELEBRATION' && hud.lastGoal) {
    const isBlue = hud.lastGoal.scoringTeam === 'blue';
    const cel = hud.celebration;
    const selectionRemaining = cel?.selectionRemainingSec ?? 0;
    const selectionWindow = Math.max(0.1, cel?.selectionWindowSec ?? 6);
    const selectionPct = Math.max(0, Math.min(100, (selectionRemaining / selectionWindow) * 100));
    const showPicker = Boolean(isBlue && cel?.canUserSwitch && onTriggerCelebration);

    return (
      <>
        <div className="pointer-events-none absolute inset-x-0 top-12 sm:top-16 z-25 flex justify-center px-4">
          <div
            className={`flex items-center gap-4 rounded-xl border-2 px-5 py-3 shadow-[0_14px_40px_rgba(0,0,0,0.65)] ${
              isBlue
                ? 'border-sky-400 bg-[#0b1e34]/94'
                : 'border-red-500 bg-[#2b0d12]/94'
            }`}
            data-testid="goal-banner"
          >
            <TeamCrest
              team={hud.lastGoal.scoringTeam}
              visual={hud.teams[hud.lastGoal.scoringTeam]}
              size={44}
            />
            <div>
              <div className="font-display text-3xl sm:text-5xl font-extrabold tracking-wider text-white leading-none">
                GOAL!
              </div>
              <div className="mt-1 text-xs sm:text-sm font-bold text-slate-200 tabular-nums">
                #{hud.lastGoal.scorerNumber} {hud.lastGoal.scorerName} · {hud.lastGoal.minute}&apos;
                {hud.lastGoal.assisterName && (
                  <span className="text-slate-300"> · Assist: {hud.lastGoal.assisterName}</span>
                )}
                {cel && (
                  <span className="text-amber-300" data-testid="goal-celebration-name">
                    {' '}· {cel.label}
                  </span>
                )}
              </div>
            </div>
            <div className="pl-3 border-l border-white/20 font-display text-3xl sm:text-4xl font-extrabold text-amber-300 tabular-nums">
              {hud.scoreBlue} - {hud.scoreRed}
            </div>
          </div>
        </div>

        {showPicker && cel ? (
          <div
            className="pointer-events-none fixed inset-x-0 bottom-3 sm:bottom-5 z-30 flex justify-center px-3"
            data-testid="celebration-trigger-bar"
          >
            <div className="pointer-events-auto max-w-full rounded-xl border border-white/15 bg-[#0a1322]/92 px-3 py-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.6)] backdrop-blur-md space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-amber-300">
                    {cel.userConfirmed ? `Performing · ${cel.label}` : 'Select Celebration'}
                  </span>
                  {!cel.userConfirmed && (
                    <span
                      data-testid="celebration-countdown"
                      className="font-clock text-xs font-bold text-slate-300 tabular-nums"
                    >
                      {selectionRemaining.toFixed(1)}s
                    </span>
                  )}
                </div>

                {onSkipCelebration && (
                  <button
                    type="button"
                    data-testid="skip-celebration-btn"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSkipCelebration();
                    }}
                    className="flex min-h-[36px] items-center gap-1 rounded-lg border border-white/15 bg-white/8 hover:bg-white/16 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-slate-100 cursor-pointer"
                  >
                    <span>Skip</span>
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {!cel.userConfirmed && (
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/12">
                  <div
                    className="h-full bg-amber-400 transition-[width] duration-75"
                    style={{ width: `${selectionPct}%` }}
                  />
                </div>
              )}

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {GOAL_CELEBRATION_CATALOG.map((item) => {
                  const active = cel.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onTriggerCelebration!(item.id);
                      }}
                      aria-pressed={active}
                      className={`min-h-[44px] shrink-0 rounded-lg border px-3 py-1.5 font-display text-xs sm:text-sm font-extrabold uppercase tracking-wide transition active:scale-95 cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-amber-400 text-[#081220]'
                          : 'border-white/15 bg-white/[0.06] text-slate-100 hover:border-sky-300/60 hover:bg-sky-400/15'
                      }`}
                    >
                      {item.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          onSkipCelebration && (
            <div className="pointer-events-none fixed bottom-4 right-4 z-30">
              <button
                type="button"
                data-testid="skip-celebration-btn"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onSkipCelebration();
                }}
                className="pointer-events-auto flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 bg-[#0a1322]/90 px-4 py-2 font-display text-sm font-extrabold uppercase tracking-wider text-white shadow-lg hover:bg-white/15 cursor-pointer"
              >
                <span>Skip Celebration</span>
                <SkipForward className="h-4 w-4" />
              </button>
            </div>
          )
        )}
      </>
    );
  }

  // 3B. BROADCAST GOAL REPLAY OVERLAY & CONTROLS
  if (screen === 'playing' && hud.phase === 'GOAL_REPLAY' && hud.replay) {
    const rep = hud.replay;
    const progressPct = Math.max(
      0,
      Math.min(100, (rep.playbackTime / Math.max(0.1, rep.durationSec)) * 100)
    );
    const isBlueGoal = rep.scoringTeam === 'blue';

    return (
      <>
        {/* Top-Left Broadcast Replay Bug */}
        <div
          className="pointer-events-none absolute left-3 sm:left-5 top-14 sm:top-16 z-25"
          data-testid="goal-replay-banner"
        >
          <div className="rounded-xl border border-white/18 bg-[#081220]/90 px-3.5 py-2 shadow-xl backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm sm:text-base font-extrabold uppercase tracking-[0.16em] text-amber-300 leading-none">
                GOAL REPLAY
              </span>
              <span className="text-slate-500">·</span>
              <span
                data-testid="goal-replay-stage"
                className="text-xs font-bold uppercase tracking-wider text-sky-200"
              >
                {rep.stageLabel}
              </span>
            </div>
            <div className="mt-1 text-xs sm:text-sm font-bold text-white tabular-nums">
              <span className={isBlueGoal ? 'text-sky-300' : 'text-red-300'}>
                #{rep.scorerNumber} {rep.scorerName}
              </span>{' '}
              · {rep.minute}&apos;
              {rep.assisterName && (
                <span className="text-slate-300"> · Assist: {rep.assisterName}</span>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Broadcast Replay Control Bar */}
        <div
          className="pointer-events-none fixed inset-x-0 bottom-3 sm:bottom-5 z-30 flex justify-center px-3"
          data-testid="goal-replay-controls"
        >
          <div className="pointer-events-auto w-full max-w-2xl rounded-xl border border-white/18 bg-[#0a1322]/92 px-3 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.65)] backdrop-blur-md space-y-2">
            {/* Replay Progress Bar */}
            <div className="flex items-center gap-2.5">
              <span className="font-clock text-[11px] font-bold text-amber-300 tabular-nums w-9">
                {rep.playbackTime.toFixed(1)}s
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/12">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-amber-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="font-clock text-[11px] font-bold text-slate-400 tabular-nums w-9 text-right">
                {rep.durationSec.toFixed(1)}s
              </span>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {onToggleReplayPause && (
                  <button
                    type="button"
                    data-testid="replay-pause-btn"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleReplayPause();
                    }}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 hover:bg-white/18 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-white cursor-pointer"
                  >
                    {rep.paused ? (
                      <Play className="h-4 w-4 fill-current" />
                    ) : (
                      <Pause className="h-4 w-4" />
                    )}
                    <span>{rep.paused ? 'Play' : 'Pause'}</span>
                  </button>
                )}

                {onRestartReplay && (
                  <button
                    type="button"
                    data-testid="replay-restart-btn"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRestartReplay();
                    }}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 hover:bg-white/16 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-100 cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span className="hidden sm:inline">Restart</span>
                  </button>
                )}

                {onSetReplaySpeed && (
                  <button
                    type="button"
                    data-testid="replay-speed-btn"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSetReplaySpeed(rep.speed < 0.8 ? 1.0 : 0.5);
                    }}
                    className="min-h-[44px] min-w-[54px] rounded-lg border border-white/15 bg-white/8 hover:bg-white/16 px-2.5 py-1.5 font-clock text-xs font-extrabold text-amber-300 cursor-pointer"
                  >
                    {rep.speed < 0.8 ? '0.5x' : '1x'}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {onSaveHighlight && (
                  <button
                    type="button"
                    data-testid="replay-save-highlight-btn"
                    disabled={rep.saved}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSaveHighlight();
                    }}
                    className={`flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider cursor-pointer ${
                      rep.saved
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 cursor-default'
                        : 'border-amber-400/60 bg-amber-400/18 text-amber-200 hover:bg-amber-400/30'
                    }`}
                  >
                    {rep.saved ? (
                      <Check className="h-4 w-4 text-emerald-300" />
                    ) : (
                      <Bookmark className="h-4 w-4 text-amber-300" />
                    )}
                    <span>{rep.saved ? 'Saved' : 'Save Highlight'}</span>
                  </button>
                )}

                {onSkipReplay && (
                  <button
                    type="button"
                    data-testid="replay-skip-btn"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSkipReplay();
                    }}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] px-4 py-1.5 font-display text-sm font-extrabold uppercase tracking-wider text-[#052010] cursor-pointer"
                  >
                    <span>Skip</span>
                    <SkipForward className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  // 4. PAUSE MODAL
  if (screen === 'paused') {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/68 px-4 py-3">
        <div
          className={`w-full max-h-full overflow-y-auto rounded-xl border border-white/18 bg-[#101824]/96 shadow-2xl ${
            subsOpen ? 'max-w-2xl p-4 sm:p-5' : compact ? 'max-w-2xl p-4' : 'max-w-md p-4 sm:p-6'
          }`}
        >
          {subsOpen && canShowExhibitionSubs ? (
            <ExhibitionSubsPanel
              hud={hud}
              compact={compact}
              onBack={() => setSubsOpen(false)}
              onMakeSubstitution={onMakeSubstitution}
              onCancelSubstitution={onCancelSubstitution}
            />
          ) : compact ? (
            <div className="grid grid-cols-[0.95fr_1.15fr] gap-5 items-center">
              <div className="flex flex-col justify-between gap-3">
                <div className="pb-2 border-b border-white/12">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-display text-2xl font-extrabold tracking-wide text-white">
                      MATCH PAUSED
                    </h2>
                    <span className="font-clock text-xs font-bold text-sky-300 tabular-nums">
                      {hud.clockText}
                    </span>
                  </div>
                  <div
                    data-testid="pause-weather-summary"
                    className="mt-1 flex items-center justify-between text-[11px] font-semibold text-slate-300 tabular-nums"
                  >
                    <span
                      className={
                        hud.weather.condition === 'rainy'
                          ? 'text-sky-300 font-bold'
                          : hud.weather.condition === 'snowy'
                            ? 'text-cyan-100 font-bold'
                            : 'text-amber-300 font-bold'
                      }
                    >
                      {hud.weather.label} · {hud.weather.ballFrictionLabel}
                    </span>
                    <span>Traction {hud.weather.tractionPct}%</span>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-3 py-1">
                  <TeamCrest team="blue" visual={hud.teams.blue} size={30} />
                  <span className="font-display text-3xl font-extrabold tabular-nums text-white">
                    {hud.scoreBlue} - {hud.scoreRed}
                  </span>
                  <TeamCrest team="red" visual={hud.teams.red} size={30} />
                </div>
                <div className="flex flex-col gap-2">
                  <div
                    data-testid="pause-graphics-quickbar"
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1.5"
                  >
                    <span className="text-[11px] font-bold text-slate-300">Graphics</span>
                    <div className="inline-flex items-center gap-1">
                      {GRAPHICS_PRESET_ORDER.map((presetId: GraphicsPresetId) => (
                        <button
                          key={presetId}
                          type="button"
                          data-testid={`pause-gfx-${presetId}`}
                          onClick={() => setGfxPreset(presetId)}
                          className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase cursor-pointer ${
                            gfxSettings.preset === presetId
                              ? 'bg-emerald-500 text-[#052010]'
                              : 'bg-white/8 text-slate-200 hover:bg-white/15'
                          }`}
                        >
                          {presetId === 'medium' ? 'Med' : presetId}
                        </button>
                      ))}
                    </div>
                  </div>
                  {canShowExhibitionSubs && (
                    <button
                      type="button"
                      data-testid="pause-subs-btn"
                      onClick={() => setSubsOpen(true)}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-sky-400/40 bg-sky-500/18 hover:bg-sky-500/28 py-2 text-xs font-extrabold uppercase tracking-wider text-sky-100 cursor-pointer"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      <span>{subsBtnLabel}</span>
                      {pendingSubsCount > 0 && (
                        <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-[#1b1200]">
                          {pendingSubsCount} QUEUED
                        </span>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onResume}
                    className="w-full rounded-lg bg-[#22c55e] hover:bg-[#16a34a] py-2 font-display text-lg font-extrabold tracking-wide text-[#062010] cursor-pointer"
                  >
                    RESUME MATCH
                  </button>
                  <div className={isCareerMatch ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-2 gap-2'}>
                    {!isCareerMatch && (
                      <button
                        type="button"
                        onClick={onRestart}
                        className="rounded-lg border border-white/20 bg-white/8 hover:bg-white/14 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        Restart Match
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onReturnTitle}
                      className="rounded-lg border border-white/20 bg-white/8 hover:bg-white/14 py-2 text-xs font-bold text-slate-200 cursor-pointer"
                    >
                      {exitLabel}
                    </button>
                  </div>
                </div>
              </div>
              <div className="border-l border-white/12 pl-5">
                <StatComparisonTable blue={hud.stats.blue} red={hud.stats.red} compact />
              </div>
            </div>
          ) : (
            <>
              <div className="pb-3 border-b border-white/12">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-3xl font-extrabold tracking-wide text-white">
                    MATCH PAUSED
                  </h2>
                  <span className="font-clock text-sm font-bold text-sky-300 tabular-nums">
                    {hud.clockText}
                  </span>
                </div>
                <div
                  data-testid="pause-weather-summary"
                  className="mt-1.5 flex items-center justify-between text-xs font-semibold text-slate-300 tabular-nums"
                >
                  <span
                    className={
                      hud.weather.condition === 'rainy'
                        ? 'text-sky-300 font-bold'
                        : hud.weather.condition === 'snowy'
                          ? 'text-cyan-100 font-bold'
                          : 'text-amber-300 font-bold'
                    }
                  >
                    Weather: {hud.weather.label} · Ball: {hud.weather.ballFrictionLabel}
                  </span>
                  <span>Traction {hud.weather.tractionPct}%</span>
                </div>
              </div>

              <div className="my-4">
                <StatComparisonTable blue={hud.stats.blue} red={hud.stats.red} />
              </div>

              <div
                data-testid="pause-graphics-quickbar"
                className="flex items-center justify-between gap-2 rounded-lg border border-white/12 bg-white/5 px-3 py-2"
              >
                <span className="text-xs font-bold text-slate-300">Graphics Quality</span>
                <div className="inline-flex items-center gap-1">
                  {GRAPHICS_PRESET_ORDER.map((presetId: GraphicsPresetId) => (
                    <button
                      key={presetId}
                      type="button"
                      data-testid={`pause-gfx-${presetId}`}
                      onClick={() => setGfxPreset(presetId)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-extrabold uppercase cursor-pointer ${
                        gfxSettings.preset === presetId
                          ? 'bg-emerald-500 text-[#052010]'
                          : 'bg-white/8 text-slate-200 hover:bg-white/15'
                      }`}
                    >
                      {presetId === 'medium' ? 'Med' : presetId}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2.5">
                {canShowExhibitionSubs && (
                  <button
                    type="button"
                    data-testid="pause-subs-btn"
                    onClick={() => setSubsOpen(true)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-sky-400/40 bg-sky-500/18 hover:bg-sky-500/28 py-2.5 text-sm font-extrabold uppercase tracking-wider text-sky-100 cursor-pointer"
                  >
                    <ArrowRightLeft className="h-4 w-4" />
                    <span>{subsBtnLabel}</span>
                    {pendingSubsCount > 0 && (
                      <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-[#1b1200]">
                        {pendingSubsCount} QUEUED
                      </span>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onResume}
                  className="w-full rounded-lg bg-[#22c55e] hover:bg-[#16a34a] py-2.5 font-display text-xl font-extrabold tracking-wide text-[#062010] cursor-pointer"
                >
                  RESUME MATCH
                </button>
                <div className={isCareerMatch ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-2 gap-2.5'}>
                  {!isCareerMatch && (
                    <button
                      type="button"
                      onClick={onRestart}
                      className="rounded-lg border border-white/20 bg-white/8 hover:bg-white/14 py-2.5 text-sm font-bold text-white cursor-pointer"
                    >
                      Restart Match
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onReturnTitle}
                    className="rounded-lg border border-white/20 bg-white/8 hover:bg-white/14 py-2.5 text-sm font-bold text-slate-200 cursor-pointer"
                  >
                    {exitLabel}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // 5. HALF-TIME MODAL
  if (screen === 'playing' && hud.phase === 'HALFTIME') {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/68 px-4 py-3">
        <div
          className={`w-full max-h-full overflow-y-auto rounded-xl border border-white/18 bg-[#101824]/96 shadow-2xl ${
            subsOpen ? 'max-w-2xl p-4 sm:p-5' : compact ? 'max-w-2xl p-4' : 'max-w-md p-4 sm:p-6'
          }`}
        >
          {subsOpen && canShowExhibitionSubs ? (
            <ExhibitionSubsPanel
              hud={hud}
              compact={compact}
              onBack={() => setSubsOpen(false)}
              onMakeSubstitution={onMakeSubstitution}
              onCancelSubstitution={onCancelSubstitution}
            />
          ) : compact ? (
            <div className="grid grid-cols-[0.95fr_1.15fr] gap-5 items-center">
              <div className="flex flex-col items-center gap-3 text-center">
                <div>
                  <div className="text-[11px] font-bold tracking-widest text-sky-300">45:00</div>
                  <h2 className="font-display text-3xl font-extrabold tracking-wide text-white">
                    HALF TIME
                  </h2>
                </div>
                <div className="flex items-center justify-center gap-3">
                  <TeamCrest team="blue" visual={hud.teams.blue} size={32} />
                  <span className="font-display text-3xl font-extrabold tabular-nums text-white">
                    {hud.scoreBlue} - {hud.scoreRed}
                  </span>
                  <TeamCrest team="red" visual={hud.teams.red} size={32} />
                </div>
                {canShowExhibitionSubs && (
                  <button
                    type="button"
                    data-testid="halftime-subs-btn"
                    onClick={() => setSubsOpen(true)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-sky-400/40 bg-sky-500/18 hover:bg-sky-500/28 py-2 text-xs font-extrabold uppercase tracking-wider text-sky-100 cursor-pointer"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    <span>{subsBtnLabel}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onStartSecondHalf}
                  className="w-full rounded-lg bg-[#22c55e] hover:bg-[#16a34a] py-2.5 font-display text-xl font-extrabold tracking-wide text-[#062010] cursor-pointer"
                >
                  START 2ND HALF
                </button>
              </div>
              <div className="border-l border-white/12 pl-5">
                <StatComparisonTable blue={hud.stats.blue} red={hud.stats.red} compact />
              </div>
            </div>
          ) : (
            <>
              <div className="text-center pb-4 border-b border-white/12">
                <div className="text-xs font-bold tracking-widest text-sky-300">45:00</div>
                <h2 className="font-display text-4xl font-extrabold tracking-wide text-white mt-0.5">
                  HALF TIME
                </h2>
                <div className="mt-3 flex items-center justify-center gap-4">
                  <TeamCrest team="blue" visual={hud.teams.blue} size={38} />
                  <span className="font-display text-4xl font-extrabold tabular-nums text-white">
                    {hud.scoreBlue} - {hud.scoreRed}
                  </span>
                  <TeamCrest team="red" visual={hud.teams.red} size={38} />
                </div>
              </div>

              <div className="my-4">
                <StatComparisonTable blue={hud.stats.blue} red={hud.stats.red} />
              </div>

              {canShowExhibitionSubs && (
                <button
                  type="button"
                  data-testid="halftime-subs-btn"
                  onClick={() => setSubsOpen(true)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-sky-400/40 bg-sky-500/18 hover:bg-sky-500/28 py-2.5 text-sm font-extrabold uppercase tracking-wider text-sky-100 cursor-pointer mb-2.5"
                >
                  <ArrowRightLeft className="h-4 w-4" />
                  <span>{subsBtnLabel}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onStartSecondHalf}
                className="mt-1 w-full rounded-lg bg-[#22c55e] hover:bg-[#16a34a] py-3 font-display text-2xl font-extrabold tracking-wide text-[#062010] cursor-pointer"
              >
                START 2ND HALF
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  // 5B. EXTRA TIME BREAK (Level after 90') & EXTRA TIME HALF-TIME (105')
  if (screen === 'playing' && (hud.phase === 'ET_BREAK' || hud.phase === 'ET_HALFTIME')) {
    const isBreak = hud.phase === 'ET_BREAK';
    const handleContinue = isBreak ? onStartExtraTime : onStartExtraTimeSecondHalf;
    return (
      <div
        className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 px-4 py-3"
        data-testid={isBreak ? 'et-break-modal' : 'et-halftime-modal'}
      >
        <div
          className={`w-full max-h-full overflow-y-auto rounded-xl border border-amber-300/30 bg-[#101824]/96 shadow-2xl ${
            subsOpen ? 'max-w-2xl p-4 sm:p-5' : compact ? 'max-w-2xl p-4' : 'max-w-md p-4 sm:p-6'
          }`}
        >
          {subsOpen && canShowExhibitionSubs ? (
            <ExhibitionSubsPanel
              hud={hud}
              compact={compact}
              onBack={() => setSubsOpen(false)}
              onMakeSubstitution={onMakeSubstitution}
              onCancelSubstitution={onCancelSubstitution}
            />
          ) : (
            <>
              <div className="text-center pb-4 border-b border-white/12">
                <div className="text-xs font-bold tracking-widest text-amber-300">
                  {isBreak ? '90:00 · LEVEL AFTER FULL TIME' : '105:00 · EXTRA TIME HALF-TIME'}
                </div>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-white mt-0.5">
                  {isBreak ? 'EXTRA TIME' : 'ET HALF-TIME'}
                </h2>
                <p className="mt-1 text-xs font-medium text-slate-300">
                  {isBreak
                    ? 'Two 15-minute periods. Penalties will decide the winner if still level.'
                    : 'Final 15 minutes before a Penalty Shootout.'}
                </p>
                <div className="mt-3 flex items-center justify-center gap-4">
                  <TeamCrest team="blue" visual={hud.teams.blue} size={38} />
                  <span className="font-display text-4xl font-extrabold tabular-nums text-white">
                    {hud.scoreBlue} - {hud.scoreRed}
                  </span>
                  <TeamCrest team="red" visual={hud.teams.red} size={38} />
                </div>
              </div>

              <div className="my-4">
                <StatComparisonTable blue={hud.stats.blue} red={hud.stats.red} compact={compact} />
              </div>

              {canShowExhibitionSubs && (
                <button
                  type="button"
                  data-testid="et-subs-btn"
                  onClick={() => setSubsOpen(true)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-sky-400/40 bg-sky-500/18 hover:bg-sky-500/28 py-2.5 text-sm font-extrabold uppercase tracking-wider text-sky-100 cursor-pointer mb-2.5"
                >
                  <ArrowRightLeft className="h-4 w-4" />
                  <span>{subsBtnLabel}</span>
                </button>
              )}

              <button
                type="button"
                data-testid={isBreak ? 'start-et-btn' : 'start-et2-btn'}
                onClick={() => handleContinue?.()}
                className="mt-1 w-full rounded-lg bg-[#22c55e] hover:bg-[#16a34a] py-3 font-display text-2xl font-extrabold tracking-wide text-[#062010] cursor-pointer"
              >
                {isBreak ? 'START EXTRA TIME' : 'START ET 2ND HALF'}
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  // 6. FULL-TIME / GAME OVER MODAL (Player Career routes directly to PlayerCareerPostMatch)
  if ((screen === 'gameover' || hud.phase === 'FULLTIME') && !isCareerMatch) {
    const so = hud.penaltyShootout;
    const decidedOnPens = hud.decidedBy === 'penalties' && so;
    const decidedAet = hud.decidedBy === 'extra_time';
    const blueWon = decidedOnPens
      ? so.blueScore > so.redScore
      : hud.scoreBlue > hud.scoreRed;
    const redWon = decidedOnPens
      ? so.redScore > so.blueScore
      : hud.scoreRed > hud.scoreBlue;

    const resultTitle = decidedOnPens
      ? blueWon
        ? 'VICTORY ON PENALTIES'
        : 'DEFEAT ON PENALTIES'
      : decidedAet
        ? blueWon
          ? 'FULL TIME (AET) · VICTORY'
          : 'FULL TIME (AET) · DEFEAT'
        : blueWon
          ? 'FULL TIME · VICTORY'
          : redWon
            ? 'FULL TIME · DEFEAT'
            : 'FULL TIME · DRAW';
    const resultAccent = blueWon
      ? 'text-emerald-400'
      : redWon
        ? 'text-red-400'
        : 'text-amber-300';

    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/74 px-4 py-3">
        <div
          className={`w-full rounded-xl border border-white/20 bg-[#101824]/96 shadow-2xl max-h-full overflow-y-auto ${
            compact ? 'max-w-2xl p-4' : 'max-w-lg p-4 sm:p-6'
          }`}
        >
          {compact ? (
            <div className="grid grid-cols-[0.95fr_1.15fr] gap-5 items-center">
              <div className="flex flex-col items-center gap-2.5 text-center">
                <div className={`font-display text-2xl font-extrabold tracking-wider ${resultAccent}`}>
                  {resultTitle}
                </div>
                <div className="flex items-center justify-center gap-4">
                  <div className="flex flex-col items-center gap-0.5">
                    <TeamCrest team="blue" visual={hud.teams.blue} size={34} />
                    <span className="text-[10px] font-bold text-sky-300">{hud.teams.blue.code}</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="font-display text-4xl font-extrabold tabular-nums text-white leading-none">
                      {hud.scoreBlue} - {hud.scoreRed}
                    </span>
                    {decidedOnPens && (
                      <span className="mt-1 font-clock text-xs font-extrabold text-amber-300 tabular-nums">
                        PENS {so.blueScore} - {so.redScore}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col items-center gap-0.5">
                    <TeamCrest team="red" visual={hud.teams.red} size={34} />
                    <span className="text-[10px] font-bold text-red-400">{hud.teams.red.code}</span>
                  </div>
                </div>
                {hud.goals.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-300">
                    {hud.goals.map((g, i) => (
                      <span key={`${g.scorerName}-${i}`} className="tabular-nums">
                        <span className={g.scoringTeam === 'blue' ? 'text-sky-300 font-bold' : 'text-red-400 font-bold'}>
                          {g.scorerName}
                        </span>{' '}
                        {g.minute}&apos;
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-1 grid w-full grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-start="true"
                    onClick={onRestart}
                    className="rounded-lg bg-[#22c55e] hover:bg-[#16a34a] py-2 font-display text-lg font-extrabold tracking-wide text-[#062010] cursor-pointer"
                  >
                    REMATCH
                  </button>
                  <button
                    type="button"
                    onClick={onReturnTitle}
                    className="rounded-lg border border-white/20 bg-white/8 hover:bg-white/14 py-2 font-display text-lg font-bold tracking-wide text-white cursor-pointer"
                  >
                    MAIN MENU
                  </button>
                </div>
                {onOpenHighlights && (
                  <button
                    type="button"
                    data-testid="fulltime-highlights-btn"
                    onClick={onOpenHighlights}
                    className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/12 hover:bg-amber-400/20 py-1.5 font-display text-sm font-extrabold tracking-wider text-amber-200 cursor-pointer"
                  >
                    <Film className="h-4 w-4" />
                    <span>SAVED HIGHLIGHTS</span>
                  </button>
                )}
              </div>
              <div className="border-l border-white/12 pl-5">
                <StatComparisonTable blue={hud.stats.blue} red={hud.stats.red} compact />
              </div>
            </div>
          ) : (
            <>
              <div className="text-center pb-4 border-b border-white/12">
                <div className={`font-display text-3xl sm:text-4xl font-extrabold tracking-wider ${resultAccent}`}>
                  {resultTitle}
                </div>
                <div className="mt-3 flex items-center justify-center gap-5">
                  <div className="flex flex-col items-center gap-1">
                    <TeamCrest team="blue" visual={hud.teams.blue} size={44} />
                    <span className="text-xs font-bold text-sky-300">{hud.teams.blue.code}</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="font-display text-5xl font-extrabold tabular-nums text-white leading-none">
                      {hud.scoreBlue} - {hud.scoreRed}
                    </span>
                    {decidedOnPens && (
                      <span
                        data-testid="fulltime-penalty-score"
                        className="mt-1.5 font-clock text-sm font-extrabold text-amber-300 tabular-nums"
                      >
                        PENS {so.blueScore} - {so.redScore}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <TeamCrest team="red" visual={hud.teams.red} size={44} />
                    <span className="text-xs font-bold text-red-400">{hud.teams.red.code}</span>
                  </div>
                </div>

                {hud.goals.length > 0 && (
                  <div className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-slate-300">
                    {hud.goals.map((g, i) => (
                      <span key={`${g.scorerName}-${i}`} className="tabular-nums">
                        <span className={g.scoringTeam === 'blue' ? 'text-sky-300 font-bold' : 'text-red-400 font-bold'}>
                          {g.scorerName}
                        </span>{' '}
                        {g.minute}&apos;
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="my-4">
                <StatComparisonTable blue={hud.stats.blue} red={hud.stats.red} />
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  data-start="true"
                  onClick={onRestart}
                  className="rounded-lg bg-[#22c55e] hover:bg-[#16a34a] py-3 font-display text-xl font-extrabold tracking-wide text-[#062010] cursor-pointer"
                >
                  REMATCH
                </button>
                <button
                  type="button"
                  onClick={onReturnTitle}
                  className="rounded-lg border border-white/20 bg-white/8 hover:bg-white/14 py-3 font-display text-xl font-bold tracking-wide text-white cursor-pointer"
                >
                  MAIN MENU
                </button>
              </div>
              {onOpenHighlights && (
                <button
                  type="button"
                  data-testid="fulltime-highlights-btn"
                  onClick={onOpenHighlights}
                  className="mt-2.5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-amber-400/35 bg-amber-400/12 hover:bg-amber-400/20 py-2.5 font-display text-base font-extrabold tracking-wider text-amber-200 cursor-pointer"
                >
                  <Film className="h-4 w-4" />
                  <span>SAVED HIGHLIGHTS</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  return pendingSubsCount > 0 && screen === 'playing' && canShowExhibitionSubs && hud.phase === 'LIVE' ? (
    <div
      className="pointer-events-none fixed left-1/2 top-14 -translate-x-1/2 z-25"
      data-testid="pending-sub-pill"
    >
      <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-[#0f172a]/90 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-200 shadow-lg">
        <ArrowRightLeft className="h-3 w-3 text-amber-300" />
        <span>
          {pendingSubsCount === 1
            ? `Sub Pending · #${hud.manualSubs!.pending[0].playerOutNumber}→#${hud.manualSubs!.pending[0].playerInNumber} (Next Stoppage)`
            : `${pendingSubsCount} Subs Pending (Next Stoppage)`}
        </span>
      </div>
    </div>
  ) : null;
};

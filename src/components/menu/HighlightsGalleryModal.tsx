import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Film,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { getGoalCelebrationMeta } from '../../game/celebrations';
import {
  applyReplayFrameToMatchState,
  createReplayRenderState,
  highlightsGalleryStore,
  useHighlightsGallery,
  type GoalHighlightClip,
  type GoalHighlightSummary,
} from '../../game/goalReplay';
import { getEffectiveCanvasDpr, graphicsSettingsStore } from '../../game/graphicsSettings';
import { renderMatchFrame } from '../../game/renderer';
import type { MatchState } from '../../game/types';
import { TeamCrest } from '../TeamCrest';

interface HighlightsGalleryModalProps {
  open: boolean;
  onClose: () => void;
}

function formatSavedDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Saved';
  }
}

const HighlightCanvasPlayer: React.FC<{
  clip: GoalHighlightClip;
  onBack: () => void;
}> = ({ clip, onBack }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderStateRef = useRef<MatchState | null>(null);
  const playbackRef = useRef({
    time: 0,
    paused: false,
    speed: 1,
    stageLabel: 'Build-Up',
  });

  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [uiTime, setUiTime] = useState(0);
  const [stageLabel, setStageLabel] = useState('Build-Up');

  useEffect(() => {
    renderStateRef.current = createReplayRenderState(clip);
    playbackRef.current = {
      time: 0,
      paused: false,
      speed: 1,
      stageLabel: 'Build-Up',
    };
    setPaused(false);
    setSpeed(1);
    setUiTime(0);
    setStageLabel('Build-Up');
  }, [clip]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let viewport = { width: 800, height: 450 };
    const resize = () => {
      const w = Math.max(240, Math.round(canvas.clientWidth || 800));
      const h = Math.max(160, Math.round(canvas.clientHeight || 450));
      const dpr = getEffectiveCanvasDpr(graphicsSettingsStore.get());
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      viewport = { width: w, height: h };
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    let lastTs = performance.now();
    let uiAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const state = renderStateRef.current;
      const pb = playbackRef.current;
      if (state) {
        const res = applyReplayFrameToMatchState(state, clip, pb.time, false);
        pb.stageLabel = res.stageLabel;

        if (!pb.paused) {
          pb.time += dt * res.autoSlowMo * pb.speed;
          if (pb.time >= clip.durationSec) {
            pb.time = clip.durationSec;
            pb.paused = true;
            setPaused(true);
          }
        }

        renderMatchFrame(ctx, state, viewport);

        uiAccum += dt;
        if (uiAccum >= 0.08 || pb.paused) {
          uiAccum = 0;
          setUiTime(pb.time);
          setStageLabel(pb.stageLabel);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [clip]);

  const handleTogglePause = () => {
    const pb = playbackRef.current;
    if (pb.paused && pb.time >= clip.durationSec - 0.05) {
      pb.time = 0;
      if (renderStateRef.current) {
        applyReplayFrameToMatchState(renderStateRef.current, clip, 0, true);
      }
    }
    pb.paused = !pb.paused;
    setPaused(pb.paused);
  };

  const handleRestart = () => {
    const pb = playbackRef.current;
    pb.time = 0;
    pb.paused = false;
    if (renderStateRef.current) {
      applyReplayFrameToMatchState(renderStateRef.current, clip, 0, true);
    }
    setPaused(false);
    setUiTime(0);
  };

  const handleSpeedChange = (nextSpeed: number) => {
    playbackRef.current.speed = nextSpeed;
    setSpeed(nextSpeed);
  };

  const handleScrub = (nextTime: number) => {
    const pb = playbackRef.current;
    pb.time = Math.max(0, Math.min(clip.durationSec, nextTime));
    if (renderStateRef.current) {
      applyReplayFrameToMatchState(renderStateRef.current, clip, pb.time, true);
    }
    setUiTime(pb.time);
  };

  const celMeta = getGoalCelebrationMeta(clip.goal.celebrationId);

  return (
    <div className="flex flex-col gap-3" data-testid="highlight-player-view">
      {/* Top Info Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          data-testid="highlight-player-back"
          className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-100 hover:bg-white/15 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>All Highlights</span>
        </button>

        <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-white tabular-nums">
          <TeamCrest team="blue" visual={clip.homeTeam} size={24} />
          <span>{clip.homeTeam.code}</span>
          <span className="font-display text-lg text-amber-300">
            {clip.scoreBlue} - {clip.scoreRed}
          </span>
          <span>{clip.awayTeam.code}</span>
          <TeamCrest team="red" visual={clip.awayTeam} size={24} />
        </div>
      </div>

      {/* Broadcast Canvas Viewport */}
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/15 bg-[#09121e] shadow-2xl">
        <canvas
          ref={canvasRef}
          data-testid="highlight-replay-canvas"
          className="block h-full w-full"
        />

        {/* Broadcast Replay Corner Tag */}
        <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-white/15 bg-[#081220]/86 px-3 py-1.5 backdrop-blur-sm">
          <div className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-[0.14em] text-amber-300 leading-none">
            REPLAY · {stageLabel}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs font-bold text-slate-100 tabular-nums">
            #{clip.goal.scorerNumber} {clip.goal.scorerName} · {clip.goal.minute}&apos;
            {clip.goal.assisterName ? ` · Assist: ${clip.goal.assisterName}` : ''}
          </div>
        </div>
      </div>

      {/* Scrubber & Playback Controls */}
      <div className="rounded-xl border border-white/12 bg-[#13223b] p-3 space-y-2.5">
        <div className="flex items-center gap-3">
          <span className="font-clock text-xs font-bold text-sky-300 tabular-nums w-10">
            {uiTime.toFixed(1)}s
          </span>
          <input
            type="range"
            aria-label="Replay timeline"
            min={0}
            max={Math.max(0.1, clip.durationSec)}
            step={0.05}
            value={Math.min(uiTime, clip.durationSec)}
            onChange={(e) => handleScrub(Number(e.target.value))}
            className="h-2 flex-1 cursor-pointer accent-amber-400"
          />
          <span className="font-clock text-xs font-bold text-slate-400 tabular-nums w-10 text-right">
            {clip.durationSec.toFixed(1)}s
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePause}
              data-testid="highlight-toggle-play"
              className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 font-display text-sm font-extrabold uppercase tracking-wider text-[#052010] cursor-pointer"
            >
              {paused ? <Play className="h-4 w-4 fill-current" /> : <Pause className="h-4 w-4" />}
              <span>{paused ? 'Play' : 'Pause'}</span>
            </button>

            <button
              type="button"
              onClick={handleRestart}
              data-testid="highlight-restart"
              className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 hover:bg-white/15 px-3.5 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Restart</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Speed
            </span>
            {[0.5, 1].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => handleSpeedChange(s)}
                className={`min-h-[44px] min-w-[48px] rounded-lg border px-3 py-1.5 font-clock text-xs font-extrabold cursor-pointer ${
                  Math.abs(speed - s) < 0.05
                    ? 'border-amber-400 bg-amber-400 text-[#081220]'
                    : 'border-white/15 bg-white/8 text-slate-200 hover:bg-white/15'
                }`}
              >
                {s === 0.5 ? '0.5x' : '1x'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px] text-slate-400">
          <span>
            {clip.competitionName} · Celebration: {celMeta.label}
          </span>
          <span>Saved {formatSavedDate(clip.savedAt)}</span>
        </div>
      </div>
    </div>
  );
};

export const HighlightsGalleryModal: React.FC<HighlightsGalleryModalProps> = ({
  open,
  onClose,
}) => {
  const summaries = useHighlightsGallery();
  const [activeClip, setActiveClip] = useState<GoalHighlightClip | null>(null);
  const [loadingClipId, setLoadingClipId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  useEffect(() => {
    if (!open) {
      setActiveClip(null);
      setLoadingClipId(null);
      setConfirmClearAll(false);
    } else {
      void highlightsGalleryStore.hydrateFromIndexedDB();
    }
  }, [open]);

  if (!open) return null;

  const handleWatch = async (summary: GoalHighlightSummary) => {
    setLoadingClipId(summary.id);
    const clip = await highlightsGalleryStore.getHighlightClip(summary.id);
    setLoadingClipId(null);
    if (clip) {
      setActiveClip(clip);
    }
  };

  const handleDelete = async (id: string) => {
    await highlightsGalleryStore.deleteHighlight(id);
    if (activeClip?.id === id) {
      setActiveClip(null);
    }
  };

  const handleClearAll = async () => {
    await highlightsGalleryStore.clearHighlights();
    setActiveClip(null);
    setConfirmClearAll(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="highlights-gallery-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 px-3 py-4 sm:px-6 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border-2 border-[#3b608f] bg-[#0d192e] p-4 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.8)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/12 pb-3">
          <div className="flex items-center gap-2.5">
            <Film className="h-5 w-5 text-amber-300 shrink-0" />
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-white leading-none">
                SAVED HIGHLIGHTS
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Offline Goal Replays · {summaries.length} saved locally
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="highlights-close-btn"
            aria-label="Close Highlights Gallery"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-slate-200 hover:bg-white/15 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4">
          {activeClip ? (
            <HighlightCanvasPlayer clip={activeClip} onBack={() => setActiveClip(null)} />
          ) : summaries.length === 0 ? (
            <div
              data-testid="highlights-empty-state"
              className="rounded-xl border border-white/10 bg-[#13223b] px-5 py-10 text-center"
            >
              <Film className="mx-auto h-10 w-10 text-slate-500" />
              <h3 className="mt-3 font-display text-xl font-extrabold tracking-wide text-white">
                NO SAVED HIGHLIGHTS YET
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-xs sm:text-sm text-slate-300 leading-relaxed">
                Score a goal in Exhibition or Player Career, then tap{' '}
                <strong className="text-amber-300">Save Highlight</strong> during the goal replay to
                store it offline and rewatch anytime.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-2.5" data-testid="highlights-list">
                {summaries.map((item) => {
                  const isBlue = item.goal.scoringTeam === 'blue';
                  const celMeta = getGoalCelebrationMeta(item.goal.celebrationId);
                  return (
                    <div
                      key={item.id}
                      data-testid={`highlight-item-${item.id}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#13223b] px-3.5 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex items-center gap-1.5 shrink-0">
                          <TeamCrest team="blue" visual={item.homeTeam} size={28} />
                          <span className="font-display text-xl font-extrabold text-white tabular-nums px-1">
                            {item.scoreBlue} - {item.scoreRed}
                          </span>
                          <TeamCrest team="red" visual={item.awayTeam} size={28} />
                        </div>

                        <div className="min-w-0">
                          <div className="truncate text-sm font-extrabold text-white tabular-nums">
                            <span className={isBlue ? 'text-sky-300' : 'text-red-300'}>
                              #{item.goal.scorerNumber} {item.goal.scorerName}
                            </span>{' '}
                            · {item.goal.minute}&apos;
                          </div>
                          <div className="truncate text-[11px] font-semibold text-slate-400">
                            {item.competitionName} · {celMeta.shortLabel} · {item.durationSec.toFixed(1)}s ·{' '}
                            {formatSavedDate(item.savedAt)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={loadingClipId === item.id}
                          onClick={() => {
                            void handleWatch(item);
                          }}
                          data-testid={`highlight-watch-${item.id}`}
                          className="flex min-h-[44px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 font-display text-sm font-extrabold uppercase tracking-wider text-[#052010] cursor-pointer disabled:opacity-60"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          <span>{loadingClipId === item.id ? 'Loading...' : 'Watch'}</span>
                        </button>

                        <button
                          type="button"
                          aria-label={`Delete highlight by ${item.goal.scorerName}`}
                          onClick={() => {
                            void handleDelete(item.id);
                          }}
                          data-testid={`highlight-delete-${item.id}`}
                          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-red-400/35 bg-red-500/12 text-red-300 hover:bg-red-500/25 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {summaries.length > 1 && (
                <div className="flex justify-end pt-1">
                  {!confirmClearAll ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(true)}
                      className="min-h-[44px] rounded-lg border border-white/12 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 cursor-pointer"
                    >
                      Clear All Highlights
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-red-300">Delete all saved goals?</span>
                      <button
                        type="button"
                        onClick={() => {
                          void handleClearAll();
                        }}
                        className="min-h-[44px] rounded-lg bg-red-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(false)}
                        className="min-h-[44px] rounded-lg border border-white/15 bg-white/8 px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

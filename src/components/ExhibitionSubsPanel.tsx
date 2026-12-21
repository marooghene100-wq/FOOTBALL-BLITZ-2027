import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRightLeft, Check, Clock, X } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface ExhibitionSubsPanelProps {
  hud: HudSnapshot;
  compact?: boolean;
  onBack: () => void;
  onMakeSubstitution?: (
    playerOutId: string,
    benchIndex: number
  ) => { ok: boolean; status: 'applied' | 'queued' | 'error'; message?: string };
  onCancelSubstitution?: (pendingId: string) => void;
}

export const ExhibitionSubsPanel: React.FC<ExhibitionSubsPanelProps> = ({
  hud,
  compact = false,
  onBack,
  onMakeSubstitution,
  onCancelSubstitution,
}) => {
  const manual = hud.manualSubs;
  const [selectedOutId, setSelectedOutId] = useState<string | null>(null);
  const [selectedBenchIndex, setSelectedBenchIndex] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'queued' | 'error'; text: string } | null>(
    null
  );

  const selectedOut = useMemo(
    () => manual?.onPitch.find((p) => p.id === selectedOutId) ?? null,
    [manual, selectedOutId]
  );
  const selectedIn = useMemo(
    () => manual?.bench.find((b) => b.index === selectedBenchIndex) ?? null,
    [manual, selectedBenchIndex]
  );

  if (!manual) return null;

  const isBreak =
    hud.phase === 'HALFTIME' || hud.phase === 'ET_BREAK' || hud.phase === 'ET_HALFTIME';
  const totalCommitted = manual.subsUsed + manual.pending.length;
  const subsRemaining = Math.max(0, manual.maxSubs - totalCommitted);
  const windowsRemaining = Math.max(0, manual.maxWindows - manual.windowsUsed);
  const canSubmit =
    Boolean(selectedOut && selectedIn) &&
    !selectedOut?.sentOff &&
    !selectedOut?.queued &&
    !selectedIn?.used &&
    !selectedIn?.queued &&
    subsRemaining > 0 &&
    (isBreak || manual.pending.length > 0 || windowsRemaining > 0);

  const handleConfirm = () => {
    if (!selectedOut || !selectedIn || !onMakeSubstitution) return;
    const res = onMakeSubstitution(selectedOut.id, selectedIn.index);
    if (res.ok) {
      setFeedback({
        kind: res.status === 'applied' ? 'ok' : 'queued',
        text:
          res.status === 'applied'
            ? `Sub completed: #${selectedOut.number} ${selectedOut.name} off, #${selectedIn.number} ${selectedIn.name} on.`
            : `Queued for next stoppage: #${selectedOut.number} ${selectedOut.name} off, #${selectedIn.number} ${selectedIn.name} on.`,
      });
      setSelectedOutId(null);
      setSelectedBenchIndex(null);
    } else {
      setFeedback({
        kind: 'error',
        text: res.message ?? 'Could not make that substitution.',
      });
    }
  };

  return (
    <div className="flex flex-col gap-3" data-testid="exhibition-subs-panel">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/12">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-md border border-white/18 bg-white/8 hover:bg-white/14 px-2.5 py-1 text-xs font-bold text-slate-200 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
          <div>
            <h3 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-white leading-none">
              SUBSTITUTIONS
            </h3>
            <p className="mt-0.5 text-[11px] font-semibold text-slate-300 tabular-nums">
              {hud.teams.blue.name} · Subs {totalCommitted}/{manual.maxSubs} · Windows{' '}
              {manual.windowsUsed}/{manual.maxWindows}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${
            manual.canApplyNow
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
              : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
          }`}
        >
          {manual.canApplyNow ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>{isBreak ? 'Break · Applies Now' : 'Ball Out · Applies Now'}</span>
            </>
          ) : (
            <>
              <Clock className="h-3.5 w-3.5" />
              <span>Ball In Play · Next Stoppage</span>
            </>
          )}
        </span>
      </div>

      {/* Feedback notice */}
      {feedback && (
        <div
          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
            feedback.kind === 'ok'
              ? 'border-emerald-400/35 bg-emerald-500/14 text-emerald-200'
              : feedback.kind === 'queued'
                ? 'border-amber-400/35 bg-amber-500/14 text-amber-100'
                : 'border-red-400/35 bg-red-500/14 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Pending queue */}
      {manual.pending.length > 0 && (
        <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 p-2.5">
          <div className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300 mb-1.5">
            Queued for Next Stoppage ({manual.pending.length})
          </div>
          <div className="flex flex-col gap-1.5">
            {manual.pending.map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between gap-2 rounded-md bg-black/25 px-2.5 py-1.5 text-xs font-semibold text-white"
              >
                <div className="flex items-center gap-2 min-w-0 truncate">
                  <span className="text-red-300 truncate">
                    #{req.playerOutNumber} {req.playerOutName}
                  </span>
                  <ArrowRightLeft className="h-3 w-3 shrink-0 text-amber-300" />
                  <span className="text-emerald-300 truncate">
                    #{req.playerInNumber} {req.playerInName}
                  </span>
                </div>
                {onCancelSubstitution && (
                  <button
                    type="button"
                    data-testid={`cancel-sub-${req.id}`}
                    onClick={() => onCancelSubstitution(req.id)}
                    className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/8 hover:bg-white/16 px-2 py-0.5 text-[10px] font-bold text-slate-200 cursor-pointer shrink-0"
                  >
                    <X className="h-3 w-3" />
                    <span>Cancel</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty bench safety message */}
      {manual.bench.length === 0 ? (
        <div className="rounded-lg border border-white/12 bg-white/5 px-4 py-6 text-center text-xs font-semibold text-slate-300">
          No substitute bench is available for this match. Start from Exhibition Setup to pick a full squad.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* On Pitch column */}
          <div className="flex flex-col min-h-0">
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-widest text-slate-300">
              <span>On Pitch (Select Off)</span>
              <span className="text-sky-300">{selectedOut ? `#${selectedOut.number} ${selectedOut.name}` : 'None'}</span>
            </div>
            <div
              className={`flex flex-col gap-1 overflow-y-auto pr-1 ${
                compact ? 'max-h-40' : 'max-h-56'
              }`}
            >
              {manual.onPitch.map((p) => {
                const disabled = p.sentOff || p.queued;
                const active = selectedOutId === p.id;
                const stamPct = Math.max(0, Math.min(100, p.stamina));
                const stamColor =
                  stamPct > 55 ? 'bg-emerald-400' : stamPct > 30 ? 'bg-amber-400' : 'bg-red-500';
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={disabled}
                    data-testid={`sub-out-${p.id}`}
                    onClick={() => {
                      setSelectedOutId(active ? null : p.id);
                      setFeedback(null);
                    }}
                    className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left transition ${
                      disabled
                        ? 'border-white/6 bg-white/3 opacity-45 cursor-not-allowed'
                        : active
                          ? 'border-red-400/75 bg-red-500/20 text-white cursor-pointer'
                          : 'border-white/10 bg-white/5 hover:bg-white/12 text-slate-100 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-8 shrink-0 text-[10px] font-extrabold text-sky-300">
                        {p.role}
                      </span>
                      <span className="w-5 shrink-0 text-[11px] font-bold text-slate-400 tabular-nums">
                        {p.number}
                      </span>
                      <span className="truncate text-xs font-bold">{p.name}</span>
                      {p.yellowCards > 0 && (
                        <span className="h-3 w-2 shrink-0 rounded-[1px] bg-amber-400" title="Yellow Card" />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {p.queued ? (
                        <span className="text-[9px] font-extrabold uppercase text-amber-300">OFF</span>
                      ) : p.sentOff ? (
                        <span className="text-[9px] font-extrabold uppercase text-red-400">RED</span>
                      ) : (
                        <>
                          <div className="h-1.5 w-10 overflow-hidden rounded-full bg-white/15">
                            <div className={`h-full ${stamColor}`} style={{ width: `${stamPct}%` }} />
                          </div>
                          <span className="w-7 text-right text-[10px] font-bold tabular-nums text-slate-300">
                            {stamPct}%
                          </span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bench column */}
          <div className="flex flex-col min-h-0">
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-widest text-slate-300">
              <span>Bench (Select On)</span>
              <span className="text-emerald-300">
                {selectedIn ? `#${selectedIn.number} ${selectedIn.name}` : 'None'}
              </span>
            </div>
            <div
              className={`flex flex-col gap-1 overflow-y-auto pr-1 ${
                compact ? 'max-h-40' : 'max-h-56'
              }`}
            >
              {manual.bench.map((b) => {
                const disabled = b.used || b.queued;
                const active = selectedBenchIndex === b.index;
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={disabled}
                    data-testid={`sub-in-${b.index}`}
                    onClick={() => {
                      setSelectedBenchIndex(active ? null : b.index);
                      setFeedback(null);
                    }}
                    className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left transition ${
                      disabled
                        ? 'border-white/6 bg-white/3 opacity-45 cursor-not-allowed'
                        : active
                          ? 'border-emerald-400/75 bg-emerald-500/20 text-white cursor-pointer'
                          : 'border-white/10 bg-white/5 hover:bg-white/12 text-slate-100 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-8 shrink-0 text-[10px] font-extrabold text-emerald-300">
                        {b.position}
                      </span>
                      <span className="w-5 shrink-0 text-[11px] font-bold text-slate-400 tabular-nums">
                        {b.number}
                      </span>
                      <span className="truncate text-xs font-bold">{b.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {b.used ? (
                        <span className="text-[9px] font-extrabold uppercase text-slate-400">USED</span>
                      ) : b.queued ? (
                        <span className="text-[9px] font-extrabold uppercase text-amber-300">ON</span>
                      ) : (
                        <span className="text-[11px] font-extrabold tabular-nums text-white">
                          {b.overall}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Confirm bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/12">
        <div className="text-xs font-semibold text-slate-300 truncate">
          {selectedOut && selectedIn ? (
            <>
              <span className="text-red-300">
                #{selectedOut.number} {selectedOut.name}
              </span>{' '}
              <span className="text-slate-500">→</span>{' '}
              <span className="text-emerald-300">
                #{selectedIn.number} {selectedIn.name}
              </span>
            </>
          ) : (
            <span>Select one player off and one substitute on.</span>
          )}
        </div>
        <button
          type="button"
          disabled={!canSubmit}
          data-testid="confirm-manual-sub-btn"
          onClick={handleConfirm}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-display text-sm font-extrabold uppercase tracking-wider transition ${
            !canSubmit
              ? 'bg-white/10 text-slate-500 cursor-not-allowed'
              : manual.canApplyNow
                ? 'bg-[#22c55e] hover:bg-[#16a34a] text-[#052010] cursor-pointer'
                : 'bg-amber-400 hover:bg-amber-300 text-[#1b1200] cursor-pointer'
          }`}
        >
          <ArrowRightLeft className="h-4 w-4" />
          <span>{manual.canApplyNow ? 'Confirm Sub' : 'Queue for Next Stoppage'}</span>
        </button>
      </div>
    </div>
  );
};

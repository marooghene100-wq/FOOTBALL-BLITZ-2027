import React, { useEffect } from 'react';
import {
  CheckCircle2,
  Mic,
  Newspaper,
  Quote,
  Radio,
} from 'lucide-react';
import type {
  PressConferenceQuestion,
  PressConferenceSession,
  PressResponseTone,
} from '../../game/playerCareer';

export interface PressAnswerFeedback {
  questionId: string;
  headline: string;
  reaction: string;
  appliedLabels: string[];
  chosenLabel: string;
  tone: PressResponseTone;
}

interface PlayerCareerPressConferenceModalProps {
  session: PressConferenceSession | null;
  lastFeedback: PressAnswerFeedback | null;
  mediaRelationship: number;
  reputation: number;
  onSelectOption: (sessionId: string, questionId: string, optionId: string, label: string, tone: PressResponseTone) => void;
  onNextQuestion: () => void;
  onCompleteSession: (sessionId: string) => void;
}

function getToneAccent(tone: PressResponseTone): { badge: string; label: string } {
  switch (tone) {
    case 'humble':
      return { badge: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200', label: 'Humble' };
    case 'confident':
      return { badge: 'border-sky-400/35 bg-sky-500/15 text-sky-200', label: 'Confident' };
    case 'professional':
      return { badge: 'border-teal-400/35 bg-teal-500/15 text-teal-200', label: 'Professional' };
    case 'deflecting':
      return { badge: 'border-slate-400/35 bg-slate-500/15 text-slate-200', label: 'Deflecting' };
    case 'defensive':
      return { badge: 'border-amber-400/35 bg-amber-500/15 text-amber-200', label: 'Defensive' };
    case 'critical':
      return { badge: 'border-rose-400/35 bg-rose-500/15 text-rose-200', label: 'Outspoken' };
    default:
      return { badge: 'border-slate-400/35 bg-slate-600/20 text-slate-300', label: 'Composed' };
  }
}

function getEffectColor(label: string): string {
  if (label.includes('+')) return 'text-emerald-300';
  if (label.includes('-')) return 'text-rose-300';
  return 'text-sky-200';
}

export const PlayerCareerPressConferenceModal: React.FC<PlayerCareerPressConferenceModalProps> = ({
  session,
  lastFeedback,
  mediaRelationship,
  reputation,
  onSelectOption,
  onNextQuestion,
  onCompleteSession,
}) => {
  const isShowingFeedback = Boolean(lastFeedback);
  const answeredCount = session?.answers.length ?? 0;
  const totalQuestions = session?.questions.length ?? 0;
  const isSessionCompleted = Boolean(session?.completed);

  const currentQuestion: PressConferenceQuestion | null =
    session && !isSessionCompleted
      ? session.questions[answeredCount] ?? null
      : null;

  useEffect(() => {
    if (!session) return;
    if (!isShowingFeedback && !isSessionCompleted) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        if (isSessionCompleted) {
          onCompleteSession(session.id);
        } else if (isShowingFeedback) {
          onNextQuestion();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session, isShowingFeedback, isSessionCompleted, onNextQuestion, onCompleteSession]);

  if (!session) return null;

  const displayIndex = isShowingFeedback
    ? Math.max(1, answeredCount)
    : Math.min(totalQuestions, answeredCount + 1);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="press-conference-modal-title"
      data-testid="press-conference-modal"
    >
      <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-sky-400/30 bg-[#0b182e] shadow-[0_28px_72px_rgba(2,6,23,0.85)]">
        {/* Broadcast Press Room Header */}
        <div
          className="relative px-5 py-4 border-b border-white/15"
          style={{
            background: isSessionCompleted
              ? 'linear-gradient(180deg, #047857 0%, #064e3b 100%)'
              : 'linear-gradient(180deg, #1d4ed8 0%, #0f2547 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/25 bg-black/25">
                {isSessionCompleted ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-200" />
                ) : (
                  <Mic className="h-5 w-5 text-amber-300" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-sky-200/90">
                  <Radio className="h-3 w-3 text-amber-300" />
                  <span>{session.subtitle}</span>
                  <span>·</span>
                  <span className="font-clock tabular-nums">
                    Question {displayIndex} of {totalQuestions}
                  </span>
                </div>
                <h2
                  id="press-conference-modal-title"
                  className="font-display text-lg font-extrabold tracking-tight text-white"
                >
                  {session.title}
                </h2>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-200/80">
                {session.dateLabel}
              </div>
              <div className="mt-0.5 flex items-center justify-end gap-2 text-[11px] font-clock tabular-nums text-white/90">
                <span>Rep {reputation}</span>
                <span className="text-white/40">|</span>
                <span>Media {mediaRelationship}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="max-h-[75vh] overflow-y-auto p-5 space-y-4">
          {/* Feedback / Headline Reaction View */}
          {isShowingFeedback && lastFeedback ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4">
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-amber-300">
                  <Newspaper className="h-3.5 w-3.5" />
                  <span>Press Headline</span>
                </div>
                <p className="mt-1.5 font-display text-base font-bold text-white leading-snug">
                  “{lastFeedback.headline}”
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#10203a] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                    Your Quote
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${getToneAccent(lastFeedback.tone).badge}`}
                  >
                    {getToneAccent(lastFeedback.tone).label}
                  </span>
                </div>
                <p className="text-sm text-slate-200 italic">“{lastFeedback.chosenLabel}”</p>
                <div className="pt-2 border-t border-white/10 text-xs text-slate-300 leading-relaxed">
                  {lastFeedback.reaction}
                </div>
              </div>

              {lastFeedback.appliedLabels.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Immediate Impact
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                    {lastFeedback.appliedLabels.map((lbl) => (
                      <span
                        key={lbl}
                        className={`text-xs font-bold font-clock tabular-nums ${getEffectColor(lbl)}`}
                      >
                        {lbl}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-1 flex justify-end">
                {isSessionCompleted ? (
                  <button
                    type="button"
                    onClick={() => onCompleteSession(session.id)}
                    className="min-h-[44px] w-full sm:w-auto rounded-xl px-6 py-2.5 font-display text-sm font-extrabold uppercase tracking-wider text-white shadow-lg transition hover:brightness-110 active:scale-[0.98]"
                    style={{ background: 'linear-gradient(180deg, #10b981 0%, #059669 100%)' }}
                    data-testid="press-conference-finish-btn"
                  >
                    Leave Press Room
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onNextQuestion}
                    className="min-h-[44px] w-full sm:w-auto rounded-xl px-6 py-2.5 font-display text-sm font-extrabold uppercase tracking-wider text-white shadow-lg transition hover:brightness-110 active:scale-[0.98]"
                    style={{ background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)' }}
                    data-testid="press-conference-next-btn"
                  >
                    Next Question
                  </button>
                )}
              </div>
            </div>
          ) : isSessionCompleted ? (
            /* Completed Summary Fallback (e.g., after reload) */
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-4">
                <div className="text-sm font-bold text-emerald-200">
                  Press Conference Concluded
                </div>
                <p className="mt-1 text-xs text-slate-300">
                  All {session.answers.length} journalist questions have been answered and archived in your Press History.
                </p>
              </div>
              <div className="space-y-2">
                {session.answers.map((ans) => (
                  <div
                    key={ans.questionId}
                    className="rounded-lg border border-white/10 bg-[#10203a] p-3 text-xs"
                  >
                    <div className="font-bold text-amber-200">“{ans.headlineGenerated}”</div>
                    <div className="mt-1 text-slate-300">{ans.appliedLabels.join(' · ')}</div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onCompleteSession(session.id)}
                  className="min-h-[44px] w-full sm:w-auto rounded-xl px-6 py-2.5 font-display text-sm font-extrabold uppercase tracking-wider text-white shadow-lg transition hover:brightness-110"
                  style={{ background: 'linear-gradient(180deg, #10b981 0%, #059669 100%)' }}
                >
                  Leave Press Room
                </button>
              </div>
            </div>
          ) : currentQuestion ? (
            /* Active Journalist Question View */
            <div className="space-y-4">
              <div className="rounded-xl border border-white/12 bg-[#10203a] p-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-white">{currentQuestion.journalistName}</span>
                    <span className="text-slate-400"> · {currentQuestion.outletName}</span>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    {currentQuestion.category.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="mt-3 flex gap-2.5">
                  <Quote className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" />
                  <p className="text-sm sm:text-[15px] font-medium text-slate-100 leading-relaxed">
                    {currentQuestion.prompt}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Choose Your Response
                </div>
                {currentQuestion.options.map((opt) => {
                  const toneStyle = getToneAccent(opt.tone);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onSelectOption(session.id, currentQuestion.id, opt.id, opt.label, opt.tone)
                      }
                      className="w-full text-left rounded-xl border border-white/12 bg-[#0f1f39] p-3.5 transition hover:border-sky-400/50 hover:bg-[#152a4c] active:scale-[0.99] min-h-[54px]"
                      data-testid={`press-option-${opt.id}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-sm font-semibold text-white leading-snug">
                          “{opt.label}”
                        </span>
                        <span
                          className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${toneStyle.badge}`}
                        >
                          {toneStyle.label}
                        </span>
                      </div>
                      <div className="mt-1.5 text-[11px] text-slate-400">{opt.previewHint}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

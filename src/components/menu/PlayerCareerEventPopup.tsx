import React, { useEffect, useMemo } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ClipboardList,
  HeartPulse,
  Megaphone,
  Shield,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { findOfflineClubById } from '../../data/football/offlineDb';
import { clubToVisualMeta, realClubToClubDefinition } from '../../game/clubs';
import type {
  CareerDynamicEvent,
  CareerEventCategory,
  CareerEventSpeakerRole,
} from '../../game/playerCareer';
import { TeamCrest } from '../TeamCrest';
import { CreatedPlayerAvatar } from './ExhibitionCardArtwork';

export interface ResolvedCareerEventOutcome {
  event: CareerDynamicEvent;
  choiceLabel: string;
  message: string;
  appliedLabels: string[];
}

interface PlayerCareerEventPopupProps {
  event: CareerDynamicEvent | null;
  resolvedOutcome: ResolvedCareerEventOutcome | null;
  queueTotal: number;
  isRetired: boolean;
  onSelectChoice: (eventId: string, choiceId: string, choiceLabel: string) => void;
  onDismissInfo: (eventId: string) => void;
  onContinueAfterOutcome: () => void;
}

function getCategoryTitle(cat: CareerEventCategory): string {
  switch (cat) {
    case 'training':
      return 'Training Ground';
    case 'match':
      return 'Matchday & Performance';
    case 'club':
      return 'Club & Dressing Room';
    case 'transfer_contract':
      return 'Agent & Transfers';
    case 'personal_finance':
      return 'Off-Pitch & Commercial';
    case 'position_specific':
      return 'Tactical Coaching';
  }
}

function getSpeakerLabel(role: CareerEventSpeakerRole | undefined): string {
  switch (role) {
    case 'manager':
      return 'Manager';
    case 'teammate':
      return 'Teammate';
    case 'coach':
      return 'Coaching Staff';
    case 'agent':
      return 'Player Agent';
    case 'board':
      return 'Club Board';
    case 'medical':
      return 'Medical & Sports Science';
    case 'media':
      return 'Press & Media';
    case 'sponsor':
      return 'Commercial & Advisory';
    default:
      return 'Club Desk';
  }
}

function SpeakerRoleIcon({ role }: { role: CareerEventSpeakerRole | undefined }) {
  const cls = 'h-5 w-5 text-sky-200 shrink-0';
  switch (role) {
    case 'manager':
      return <UserCheck className="h-5 w-5 text-amber-300 shrink-0" />;
    case 'teammate':
      return <Users className={cls} />;
    case 'coach':
      return <ClipboardList className={cls} />;
    case 'agent':
      return <Briefcase className="h-5 w-5 text-emerald-300 shrink-0" />;
    case 'board':
      return <Shield className="h-5 w-5 text-amber-200 shrink-0" />;
    case 'medical':
      return <HeartPulse className="h-5 w-5 text-emerald-300 shrink-0" />;
    case 'media':
      return <Megaphone className="h-5 w-5 text-amber-300 shrink-0" />;
    case 'sponsor':
      return <Sparkles className="h-5 w-5 text-amber-300 shrink-0" />;
    default:
      return <ClipboardList className={cls} />;
  }
}

function getEffectToneClass(label: string): string {
  if (label.includes('Fatigue +')) return 'text-rose-300';
  if (label.includes('Fatigue -')) return 'text-emerald-300';
  if (label.includes('+')) return 'text-emerald-300';
  if (label.includes('-')) return 'text-rose-300';
  return 'text-sky-200';
}

export const PlayerCareerEventPopup: React.FC<PlayerCareerEventPopupProps> = ({
  event,
  resolvedOutcome,
  queueTotal,
  isRetired,
  onSelectChoice,
  onDismissInfo,
  onContinueAfterOutcome,
}) => {
  const displayEvent = resolvedOutcome?.event ?? event;
  const isOutcomeStep = Boolean(resolvedOutcome);
  const isDecisionEvent = Boolean(
    !isOutcomeStep &&
      displayEvent &&
      displayEvent.choices &&
      displayEvent.choices.length > 0 &&
      !displayEvent.selectedChoiceId
  );

  // Allow Enter / Escape to continue on informational pop-ups or resolved outcome screens
  useEffect(() => {
    if (!displayEvent) return;
    if (isDecisionEvent) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        if (isOutcomeStep) {
          onContinueAfterOutcome();
        } else {
          onDismissInfo(displayEvent.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [displayEvent, isDecisionEvent, isOutcomeStep, onContinueAfterOutcome, onDismissInfo]);

  const clubVisual = useMemo(() => {
    if (!displayEvent?.involvedClubId) return null;
    const club = findOfflineClubById(displayEvent.involvedClubId);
    if (!club) return null;
    return clubToVisualMeta(realClubToClubDefinition(club), 'home');
  }, [displayEvent?.involvedClubId]);

  if (!displayEvent) return null;

  const headerGradient = isOutcomeStep
    ? 'linear-gradient(180deg, #047857 0%, #064e3b 100%)'
    : isDecisionEvent && displayEvent.severity === 'major'
      ? 'linear-gradient(180deg, #c26a0c 0%, #7c3a06 100%)'
      : 'linear-gradient(180deg, #2173e6 0%, #103d8a 100%)';

  const borderClass = isOutcomeStep
    ? 'border-emerald-300/65'
    : isDecisionEvent
      ? 'border-amber-300/70'
      : 'border-sky-300/55';

  const remainingLabel =
    !isOutcomeStep && queueTotal > 1 ? ` · 1 of ${queueTotal}` : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pc-event-popup-title"
      data-testid="pc-career-event-popup"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040a16]/78 backdrop-blur-[3px] p-3 sm:p-5"
    >
      <div
        data-testid={`pc-event-popup-${displayEvent.templateId}`}
        className={`w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[22px] border-2 ${borderClass} bg-[#0b182e] shadow-[0_26px_68px_rgba(2,8,20,0.88)]`}
      >
        {/* Stadium Header Bar */}
        <div
          className="px-4 py-3.5 sm:px-5"
          style={{
            background: headerGradient,
            borderBottom: '1px solid rgba(255,255,255,0.16)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.13em] text-white/90">
              {isOutcomeStep
                ? 'Decision Recorded'
                : getCategoryTitle(displayEvent.category)}
              {' · '}
              {displayEvent.dateLabel}
              {remainingLabel}
            </p>
            <span className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/80 tabular-nums">
              Week {displayEvent.weekNumber}
            </span>
          </div>

          <h2
            id="pc-event-popup-title"
            className="mt-1 font-display text-2xl sm:text-[26px] font-extrabold tracking-wide text-white leading-tight"
            style={{ textShadow: '0 2px 0 rgba(7, 18, 40, 0.55)' }}
          >
            {displayEvent.title}
          </h2>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4">
          {/* Character / Club Context Row */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-white/12 bg-[#081224] px-3.5 py-3">
            {displayEvent.teammatePortrait ? (
              <div className="flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-sky-300/35 bg-[#0f2240]">
                <CreatedPlayerAvatar
                  shirtNumber={displayEvent.teammatePortrait.shirtNumber}
                  skinTone={displayEvent.teammatePortrait.skinTone}
                  hairColor={displayEvent.teammatePortrait.hairColor}
                  isGoalkeeper={displayEvent.teammatePortrait.isGoalkeeper}
                  className="h-[66px] w-[66px]"
                />
              </div>
            ) : clubVisual ? (
              <div className="flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#0f2240]">
                <TeamCrest team="blue" visual={clubVisual} size={46} />
              </div>
            ) : (
              <div className="flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#0f2240]">
                <SpeakerRoleIcon role={displayEvent.speakerRole} />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.11em] text-sky-300">
                <SpeakerRoleIcon role={displayEvent.speakerRole} />
                <span>{getSpeakerLabel(displayEvent.speakerRole)}</span>
              </div>
              <p className="mt-0.5 truncate font-display text-lg font-extrabold text-white leading-snug">
                {displayEvent.involvedPersonName ??
                  displayEvent.involvedClubName ??
                  'First Team Desk'}
              </p>
              {displayEvent.involvedClubName &&
                displayEvent.involvedPersonName !== displayEvent.involvedClubName && (
                  <p className="truncate text-xs font-semibold text-slate-300">
                    {displayEvent.involvedClubName}
                  </p>
                )}
            </div>

            {clubVisual && displayEvent.teammatePortrait && (
              <div className="hidden sm:flex shrink-0 items-center justify-center">
                <TeamCrest team="blue" visual={clubVisual} size={34} />
              </div>
            )}
          </div>

          {/* Outcome Step OR Event Prompt */}
          {isOutcomeStep && resolvedOutcome ? (
            <div
              data-testid="pc-event-popup-outcome"
              className="space-y-3.5"
            >
              <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Your Response: {resolvedOutcome.choiceLabel}</span>
                </div>
                <p className="text-sm font-medium text-white leading-relaxed">
                  {resolvedOutcome.message}
                </p>
                {resolvedOutcome.appliedLabels.length > 0 && (
                  <p className="pt-1 font-clock text-xs font-black tracking-wide tabular-nums flex flex-wrap gap-x-3 gap-y-1">
                    {resolvedOutcome.appliedLabels.map((lbl, idx) => (
                      <span key={idx} className={getEffectToneClass(lbl)}>
                        {lbl}
                      </span>
                    ))}
                  </p>
                )}
              </div>

              <button
                type="button"
                data-testid="pc-event-popup-continue"
                onClick={onContinueAfterOutcome}
                className="w-full min-h-[48px] rounded-xl border-2 border-emerald-300/75 bg-gradient-to-b from-[#22c55e] to-[#15803d] px-4 py-2.5 font-display text-lg font-extrabold uppercase tracking-wider text-white shadow-[0_4px_0_#0b4520] hover:brightness-110 active:translate-y-[1px] cursor-pointer"
              >
                {queueTotal > 0 ? `Continue (${queueTotal} More)` : 'Continue'}
              </button>
            </div>
          ) : (
            <>
              <p className="text-sm sm:text-[15px] font-medium text-slate-100 leading-relaxed">
                {displayEvent.description}
              </p>

              {isDecisionEvent && displayEvent.choices ? (
                <div
                  data-testid="pc-event-popup-choices"
                  className="space-y-2.5 pt-1"
                >
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-amber-300">
                    Choose Your Response
                  </p>
                  <div className="flex flex-col gap-2">
                    {displayEvent.choices.map((choice) => (
                      <button
                        key={choice.id}
                        type="button"
                        disabled={isRetired}
                        data-testid={`pc-event-popup-choice-${choice.id}`}
                        onClick={() =>
                          onSelectChoice(displayEvent.id, choice.id, choice.label)
                        }
                        className="group flex min-h-[54px] w-full flex-col items-start justify-center rounded-xl border border-amber-300/40 bg-[#102240] px-4 py-2.5 text-left hover:border-amber-300 hover:bg-[#17325c] disabled:opacity-45 cursor-pointer transition-colors"
                      >
                        <span className="font-display text-base sm:text-lg font-extrabold tracking-wide text-white group-hover:text-amber-100 leading-snug">
                          {choice.label}
                        </span>
                        <span className="mt-0.5 text-xs font-semibold text-sky-200/85">
                          {choice.hint}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="pt-1">
                  <button
                    type="button"
                    data-testid="pc-event-popup-continue"
                    onClick={() => onDismissInfo(displayEvent.id)}
                    className="w-full min-h-[48px] rounded-xl border-2 border-sky-300/75 bg-gradient-to-b from-[#2b8dff] to-[#1060e3] px-4 py-2.5 font-display text-lg font-extrabold uppercase tracking-wider text-white shadow-[0_4px_0_#0a2658] hover:brightness-110 active:translate-y-[1px] cursor-pointer"
                  >
                    {queueTotal > 1 ? `Continue (${queueTotal - 1} Remaining)` : 'Continue'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

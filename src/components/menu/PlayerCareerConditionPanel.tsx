import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  ClipboardCheck,
  Cross,
  Flame,
  Footprints,
  HeartPulse,
  Home,
  Moon,
  PartyPopper,
  ShieldAlert,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  getPhysicalStatusSummary,
  getTrainingRestrictionForInjury,
  MEDICAL_REHAB_ACTIVITIES,
  normalizeConditionExtension,
  type CareerPositionCode,
  type ClubRecoveryFacilityKind,
  type MedicalRehabActivityKind,
  type OpenWorldActivityKind,
  type PlayerCareerSave,
  type SleepChoiceKind,
} from '../../game/playerCareer';

interface PlayerCareerConditionPanelProps {
  save: PlayerCareerSave;
  isRetired?: boolean;
  onSleepChoice: (choice: SleepChoiceKind) => void;
  onClubRecovery: (facility: ClubRecoveryFacilityKind) => void;
  onOpenWorldActivity: (activity: OpenWorldActivityKind) => void;
  onMedicalRehab?: (activityId: MedicalRehabActivityKind) => void;
  conditionNotice?: string | null;
}

function getStatusBadgeStyle(tone: ReturnType<typeof getPhysicalStatusSummary>['tone']): string {
  switch (tone) {
    case 'emerald':
      return 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200';
    case 'sky':
      return 'border-sky-400/55 bg-sky-500/20 text-sky-200';
    case 'amber':
      return 'border-amber-400/55 bg-amber-500/20 text-amber-200';
    case 'orange':
      return 'border-orange-400/55 bg-orange-500/20 text-orange-200';
    case 'rose':
      return 'border-rose-400/60 bg-rose-500/20 text-rose-200';
  }
}

function getAttendanceBadgeStyle(warningLevel: 0 | 1 | 2 | 3): string {
  if (warningLevel >= 3) return 'border-rose-400/60 bg-rose-500/20 text-rose-200';
  if (warningLevel === 2) return 'border-orange-400/55 bg-orange-500/20 text-orange-200';
  if (warningLevel === 1) return 'border-amber-400/55 bg-amber-500/20 text-amber-200';
  return 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200';
}

export const PlayerCareerConditionPanel: React.FC<PlayerCareerConditionPanelProps> = ({
  save,
  isRetired = false,
  onSleepChoice,
  onClubRecovery,
  onOpenWorldActivity,
  onMedicalRehab,
  conditionNotice,
}) => {
  const pos = save.player.primaryPosition as CareerPositionCode;
  const weekNum = save.calendar?.currentWeekNumber ?? 1;
  const absDay = Math.max(1, (weekNum - 1) * 7 + (save.calendar?.activeDayIndex ?? 0) + 1);

  const condition = useMemo(
    () => normalizeConditionExtension(save.development?.condition, pos, weekNum),
    [save.development?.condition, pos, weekNum]
  );

  const [activeSubTab, setActiveSubTab] = useState<'sleep' | 'facilities' | 'medical' | 'activities'>(
    condition.activeInjury ? 'medical' : 'sleep'
  );

  const summary = useMemo(
    () =>
      getPhysicalStatusSummary({
        fitness: save.development?.fitness ?? 100,
        fatigue: save.development?.fatigue ?? 0,
        condition,
      }),
    [save.development?.fitness, save.development?.fatigue, condition]
  );

  const fatigueVal = Math.max(0, Math.min(100, Math.round(save.development?.fatigue ?? 0)));
  const fitnessVal = Math.max(0, Math.min(100, Math.round(save.development?.fitness ?? 100)));
  const activeInjury = condition.activeInjury ?? null;
  const injuryRestriction = getTrainingRestrictionForInjury(activeInjury);
  const sleptToday = condition.sleepState.sleptOnDay === absDay;
  const usedFacilityToday = condition.lastClubFacilityDay === absDay;
  const didOpenWorldToday = condition.lastOpenWorldActivityDay === absDay;
  const didRehabToday = Boolean(activeInjury && activeInjury.lastRehabDay === absDay);
  const latestNotice = conditionNotice || condition.recentConditionNotices[0] || null;

  return (
    <section
      data-testid="pc-condition-status-panel"
      className="overflow-hidden rounded-[22px] border-[3px] border-white/80 bg-[#0d1c34]/96 shadow-[0_16px_40px_rgba(4,12,28,0.62)] ring-2 ring-[#2563eb]/45"
    >
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5"
        style={{
          background: 'linear-gradient(180deg, #1f74ec 0%, #104cb5 100%)',
          borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
        }}
      >
        <div className="flex items-center gap-2">
          <HeartPulse className="h-5 w-5 text-sky-100 shrink-0" />
          <h2
            className="font-display text-lg sm:text-xl font-extrabold tracking-wider text-white leading-none"
            style={{ textShadow: '0 2px 0 #0a2658' }}
          >
            PLAYER CONDITION &amp; RECOVERY
          </h2>
        </div>

        <span
          data-testid="pc-physical-status-badge"
          className={`rounded-lg border px-3 py-1 text-xs font-extrabold uppercase tracking-wider ${
            activeInjury
              ? 'border-rose-400/70 bg-rose-500/20 text-rose-100'
              : getStatusBadgeStyle(summary.tone)
          }`}
        >
          {activeInjury
            ? summary.availabilityStatus === 'rehabilitating'
              ? 'Rehabilitating'
              : summary.availabilityStatus === 'minor_knock_playable'
                ? 'Minor Knock'
                : 'Injured'
            : summary.status}
        </span>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {/* Clean 5-column status overview (Fitness/Stamina, Sharpness, Fatigue, Recovery, Attendance) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* 1. Fitness & Match Stamina */}
          <div className="rounded-xl border border-white/12 bg-[#081529] p-3">
            <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              <span className="flex items-center gap-1">
                <BatteryCharging className="h-3.5 w-3.5 text-emerald-300" />
                Fitness &amp; Stamina
              </span>
              <span
                data-testid="pc-condition-kickoff-stamina"
                className="font-clock text-sm font-black text-emerald-300 tabular-nums"
              >
                {summary.expectedKickoffStamina}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-all"
                style={{ width: `${summary.expectedKickoffStamina}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] font-semibold text-slate-300 tabular-nums">
              Fitness {fitnessVal}% · Ceiling {summary.maxMatchStaminaCeiling}%
            </p>
          </div>

          {/* 2. Match Sharpness */}
          <div className="rounded-xl border border-white/12 bg-[#081529] p-3">
            <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              <span className="flex items-center gap-1">
                <Flame className="h-3.5 w-3.5 text-sky-300" />
                Match Sharpness
              </span>
              <span
                data-testid="pc-condition-match-sharpness"
                className={`font-clock text-sm font-black tabular-nums ${
                  summary.matchSharpness >= 80
                    ? 'text-emerald-300'
                    : summary.matchSharpness >= 60
                      ? 'text-sky-300'
                      : 'text-amber-300'
                }`}
              >
                {summary.matchSharpness}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all ${
                  summary.matchSharpness >= 80
                    ? 'bg-emerald-400'
                    : summary.matchSharpness >= 60
                      ? 'bg-sky-400'
                      : 'bg-amber-400'
                }`}
                style={{ width: `${summary.matchSharpness}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] font-semibold text-slate-300">
              {summary.sharpnessLabel} · Built via matches &amp; drills
            </p>
          </div>

          {/* 2. Career Fatigue */}
          <div className="rounded-xl border border-white/12 bg-[#081529] p-3">
            <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              <span className="flex items-center gap-1">
                <Activity className="h-3.5 w-3.5 text-amber-300" />
                Career Fatigue
              </span>
              <span
                data-testid="pc-condition-career-fatigue"
                className={`font-clock text-sm font-black tabular-nums ${
                  fatigueVal >= 70
                    ? 'text-rose-300'
                    : fatigueVal >= 45
                      ? 'text-orange-300'
                      : fatigueVal >= 25
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                }`}
              >
                {fatigueVal}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all ${
                  fatigueVal >= 70
                    ? 'bg-rose-400'
                    : fatigueVal >= 45
                      ? 'bg-orange-400'
                      : fatigueVal >= 25
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                }`}
                style={{ width: `${fatigueVal}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] font-semibold text-slate-300">
              {condition.consecutiveMatchesPlayed > 1
                ? `${condition.consecutiveMatchesPlayed} consecutive matches played`
                : 'Multi-day physical load'}
            </p>
          </div>

          {/* 3. Recovery Condition */}
          <div className="rounded-xl border border-white/12 bg-[#081529] p-3">
            <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              <span className="flex items-center gap-1">
                <Moon className="h-3.5 w-3.5 text-sky-300" />
                Recovery Condition
              </span>
              <span
                data-testid="pc-condition-recovery-label"
                className={`text-xs font-extrabold ${
                  summary.recoveryLabel === 'Optimal'
                    ? 'text-emerald-300'
                    : summary.recoveryLabel === 'Good'
                      ? 'text-sky-300'
                      : summary.recoveryLabel === 'Reduced'
                        ? 'text-amber-300'
                        : 'text-rose-300'
                }`}
              >
                {summary.recoveryLabel}
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all ${
                  summary.recoveryCondition >= 78
                    ? 'bg-sky-400'
                    : summary.recoveryCondition >= 55
                      ? 'bg-amber-400'
                      : 'bg-rose-400'
                }`}
                style={{ width: `${summary.recoveryCondition}%` }}
              />
            </div>
            <p className="mt-1.5 truncate text-[11px] font-semibold text-slate-300">
              {condition.sleepState.lateNightPenaltyActive
                ? 'Late night active — reduced sleep quality'
                : condition.sleepState.lastBedtimeLabel}
            </p>
          </div>

          {/* 4. Training Attendance */}
          <div className="rounded-xl border border-white/12 bg-[#081529] p-3">
            <div className="flex items-center justify-between gap-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              <span className="flex items-center gap-1">
                <ClipboardCheck className="h-3.5 w-3.5 text-indigo-300" />
                Attendance
              </span>
              <span
                data-testid="pc-condition-attendance-badge"
                className={`rounded border px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${getAttendanceBadgeStyle(
                  condition.attendance.warningLevel
                )}`}
              >
                {condition.attendance.statusLabel}
              </span>
            </div>
            <p
              data-testid="pc-condition-attendance-summary"
              className="mt-2 text-xs font-bold text-white"
            >
              {condition.attendance.scheduledSessionsTotal === 0
                ? 'Good Standing'
                : `${condition.attendance.attendedSessions}/${condition.attendance.scheduledSessionsTotal} Sessions Attended`}
            </p>
            <p className="mt-1 truncate text-[11px] font-semibold text-slate-300">
              {condition.attendance.activeInstruction
                ? condition.attendance.activeInstruction.completed
                  ? `Focus Done: ${condition.attendance.activeInstruction.label}`
                  : `Coach Focus: ${condition.attendance.activeInstruction.label}`
                : condition.attendance.lastManagerNote}
            </p>
          </div>
        </div>

        {/* Active Injury or Managed Return-to-Play Status Card */}
        {activeInjury ? (
          <div
            data-testid="pc-active-injury-card"
            className={`rounded-xl border-2 p-3.5 space-y-2.5 ${
              activeInjury.severity === 'major'
                ? 'border-rose-400/65 bg-rose-500/14'
                : activeInjury.severity === 'moderate'
                  ? 'border-orange-400/60 bg-orange-500/14'
                  : 'border-amber-400/55 bg-amber-500/12'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-rose-300 shrink-0" />
                <span className="font-display text-base font-extrabold tracking-wider text-white uppercase">
                  ACTIVE INJURY · {activeInjury.label}
                </span>
                <span className="rounded border border-white/20 bg-black/30 px-2 py-0.5 text-[10px] font-black uppercase text-amber-200">
                  {activeInjury.severity}
                </span>
              </div>
              <span className="font-clock text-xs font-black text-white tabular-nums">
                {Math.max(0, Math.ceil(activeInjury.estimatedDaysTotal - activeInjury.recoveryDaysCompleted))}d remaining · {activeInjury.recoveryProgressPct}% healed
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/35">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all"
                style={{ width: `${Math.max(4, activeInjury.recoveryProgressPct)}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-200">
                Sustained {activeInjury.sustainedDateLabel} ({activeInjury.source === 'match' ? 'Match' : 'Training'}) ·{' '}
                {injuryRestriction.reason ?? 'Light medical monitoring advised.'}
              </span>
              {activeSubTab !== 'medical' && !isRetired && (
                <button
                  type="button"
                  onClick={() => setActiveSubTab('medical')}
                  className="rounded-lg border border-emerald-400/55 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
                >
                  Open Medical Centre
                </button>
              )}
            </div>
          </div>
        ) : (
          (condition.returnToPlayManagedMatches ?? 0) > 0 && (
            <div
              data-testid="pc-managed-return-banner"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/45 bg-amber-500/12 px-3.5 py-2 text-xs"
            >
              <span className="font-bold text-amber-200">
                Gradual Return-to-Play Active ({condition.returnToPlayManagedMatches} match
                {(condition.returnToPlayManagedMatches ?? 0) > 1 ? 'es' : ''} left)
              </span>
              <span className="font-semibold text-slate-300">
                Medical staff recommend managed minutes and rebuilding match sharpness before full 90&apos; load.
              </span>
            </div>
          )
        )}

        {/* Status guidance + Manager attendance note */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0a172c] px-3.5 py-2.5 text-xs">
          <div className="space-y-0.5">
            <p className="font-bold text-white">{summary.headline}</p>
            <p className="font-medium text-slate-300">{summary.advice}</p>
          </div>
          {condition.attendance.warningLevel > 0 && (
            <div
              data-testid="pc-attendance-warning-banner"
              className="flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 shrink-0"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{condition.attendance.lastManagerNote}</span>
            </div>
          )}
        </div>

        {/* Interactive Recovery, Sleep, Medical Centre & Off-Pitch Controls */}
        {!isRetired && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="pc-cond-tab-sleep"
                onClick={() => setActiveSubTab('sleep')}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider transition cursor-pointer ${
                  activeSubTab === 'sleep'
                    ? 'border-sky-300/70 bg-sky-500/25 text-white'
                    : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Apartment Sleep
              </button>
              <button
                type="button"
                data-testid="pc-cond-tab-facilities"
                onClick={() => setActiveSubTab('facilities')}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider transition cursor-pointer ${
                  activeSubTab === 'facilities'
                    ? 'border-teal-300/70 bg-teal-500/25 text-white'
                    : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Club Recovery Facilities
              </button>
              <button
                type="button"
                data-testid="pc-cond-tab-medical"
                onClick={() => setActiveSubTab('medical')}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider transition cursor-pointer ${
                  activeSubTab === 'medical'
                    ? 'border-rose-300/70 bg-rose-500/25 text-white'
                    : activeInjury
                      ? 'border-rose-400/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                      : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Cross className="h-3.5 w-3.5" />
                Club Medical Centre{activeInjury ? ' (!)' : ''}
              </button>
              <button
                type="button"
                data-testid="pc-cond-tab-activities"
                onClick={() => setActiveSubTab('activities')}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider transition cursor-pointer ${
                  activeSubTab === 'activities'
                    ? 'border-amber-300/70 bg-amber-500/25 text-white'
                    : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Footprints className="h-3.5 w-3.5" />
                Off-Pitch Routine
              </button>
            </div>

            {activeSubTab === 'sleep' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <button
                  type="button"
                  data-testid="pc-sleep-early-btn"
                  disabled={sleptToday}
                  onClick={() => onSleepChoice('early_sleep')}
                  className="flex flex-col items-start rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-3 py-2.5 text-left transition hover:bg-emerald-500/20 disabled:opacity-45 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-200">
                    <Moon className="h-3.5 w-3.5" />
                    Early Sleep · 22:00
                  </span>
                  <span className="mt-1 text-[11px] font-semibold text-slate-300">
                    9h deep rest · Strong fatigue relief
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="pc-sleep-normal-btn"
                  disabled={sleptToday}
                  onClick={() => onSleepChoice('normal_sleep')}
                  className="flex flex-col items-start rounded-xl border border-sky-400/35 bg-sky-500/12 px-3 py-2.5 text-left transition hover:bg-sky-500/20 disabled:opacity-45 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-sky-200">
                    <Sun className="h-3.5 w-3.5" />
                    Normal Sleep · 23:00
                  </span>
                  <span className="mt-1 text-[11px] font-semibold text-slate-300">
                    8h sleep · Steady overnight recovery
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="pc-sleep-late-btn"
                  disabled={sleptToday}
                  onClick={() => onSleepChoice('late_sleep')}
                  className="flex flex-col items-start rounded-xl border border-amber-400/35 bg-amber-500/12 px-3 py-2.5 text-left transition hover:bg-amber-500/20 disabled:opacity-45 cursor-pointer"
                >
                  <span className="text-xs font-extrabold text-amber-200">Late Night · 01:30</span>
                  <span className="mt-1 text-[11px] font-semibold text-slate-300">
                    5.5h sleep · Weak overnight recovery
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="pc-sleep-short-btn"
                  disabled={sleptToday}
                  onClick={() => onSleepChoice('short_sleep')}
                  className="flex flex-col items-start rounded-xl border border-rose-400/35 bg-rose-500/12 px-3 py-2.5 text-left transition hover:bg-rose-500/20 disabled:opacity-45 cursor-pointer"
                >
                  <span className="text-xs font-extrabold text-rose-200">Short Sleep · 03:00</span>
                  <span className="mt-1 text-[11px] font-semibold text-slate-300">
                    4h sleep · Impairs next-day condition
                  </span>
                </button>
              </div>
            )}

            {activeSubTab === 'facilities' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  data-testid="pc-facility-icebath-btn"
                  disabled={usedFacilityToday}
                  onClick={() => onClubRecovery('ice_bath')}
                  className="flex flex-col items-start rounded-xl border border-cyan-400/35 bg-cyan-500/12 px-3 py-2.5 text-left transition hover:bg-cyan-500/20 disabled:opacity-45 cursor-pointer"
                >
                  <span className="text-xs font-extrabold text-cyan-200">Ice Bath &amp; Cryo</span>
                  <span className="mt-1 text-[11px] font-semibold text-slate-300">
                    Moderate leg recovery (less than full rest day)
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="pc-facility-physio-btn"
                  disabled={usedFacilityToday}
                  onClick={() => onClubRecovery('physio_massage')}
                  className="flex flex-col items-start rounded-xl border border-teal-400/35 bg-teal-500/12 px-3 py-2.5 text-left transition hover:bg-teal-500/20 disabled:opacity-45 cursor-pointer"
                >
                  <span className="text-xs font-extrabold text-teal-200">Club Physio &amp; Massage</span>
                  <span className="mt-1 text-[11px] font-semibold text-slate-300">
                    Targeted muscle relief &amp; recovery boost
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="pc-facility-mobility-btn"
                  disabled={usedFacilityToday}
                  onClick={() => onClubRecovery('light_mobility')}
                  className="flex flex-col items-start rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-3 py-2.5 text-left transition hover:bg-emerald-500/20 disabled:opacity-45 cursor-pointer"
                >
                  <span className="text-xs font-extrabold text-emerald-200">Light Mobility Work</span>
                  <span className="mt-1 text-[11px] font-semibold text-slate-300">
                    Gentle stretching &amp; circulation recovery
                  </span>
                </button>
              </div>
            )}

            {activeSubTab === 'activities' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <button
                  type="button"
                  data-testid="pc-ow-apartment-rest-btn"
                  disabled={didOpenWorldToday}
                  onClick={() => onOpenWorldActivity('apartment_rest')}
                  className="flex flex-col items-start rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-3 py-2.5 text-left transition hover:bg-emerald-500/20 disabled:opacity-45 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-200">
                    <Home className="h-3.5 w-3.5" />
                    Rest at Apartment
                  </span>
                  <span className="mt-1 text-[11px] font-semibold text-slate-300">
                    Supports recovery &amp; clears mild fatigue
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="pc-ow-walk-btn"
                  disabled={didOpenWorldToday}
                  onClick={() => onOpenWorldActivity('relaxed_walk')}
                  className="flex flex-col items-start rounded-xl border border-sky-400/35 bg-sky-500/12 px-3 py-2.5 text-left transition hover:bg-sky-500/20 disabled:opacity-45 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-sky-200">
                    <Footprints className="h-3.5 w-3.5" />
                    Relaxed City Walk
                  </span>
                  <span className="mt-1 text-[11px] font-semibold text-slate-300">
                    Zero fatigue cost · Clears your mind
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="pc-ow-kickabout-btn"
                  disabled={didOpenWorldToday}
                  onClick={() => onOpenWorldActivity('recreational_football')}
                  className="flex flex-col items-start rounded-xl border border-amber-400/35 bg-amber-500/12 px-3 py-2.5 text-left transition hover:bg-amber-500/20 disabled:opacity-45 cursor-pointer"
                >
                  <span className="text-xs font-extrabold text-amber-200">Park Kickabout</span>
                  <span className="mt-1 text-[11px] font-semibold text-slate-300">
                    Fun street football · Adds extra fatigue
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="pc-ow-party-btn"
                  disabled={didOpenWorldToday}
                  onClick={() => onOpenWorldActivity('late_party')}
                  className="flex flex-col items-start rounded-xl border border-rose-400/35 bg-rose-500/12 px-3 py-2.5 text-left transition hover:bg-rose-500/20 disabled:opacity-45 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-rose-200">
                    <PartyPopper className="h-3.5 w-3.5" />
                    Late-Night Party
                  </span>
                  <span className="mt-1 text-[11px] font-semibold text-slate-300">
                    Impairs overnight sleep &amp; next-day form
                  </span>
                </button>
              </div>
            )}

            {activeSubTab === 'medical' && (
              <div data-testid="pc-medical-centre-panel" className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  {MEDICAL_REHAB_ACTIVITIES.map((act) => {
                    const needsInjury = !act.allowedWhenHealthy && !activeInjury;
                    const needsProgress =
                      Boolean(activeInjury) &&
                      (activeInjury?.recoveryProgressPct ?? 0) < act.requiresMinRecoveryPct;
                    const disabled =
                      !onMedicalRehab ||
                      needsInjury ||
                      needsProgress ||
                      (activeInjury ? didRehabToday : usedFacilityToday);
                    return (
                      <button
                        key={act.id}
                        type="button"
                        data-testid={`pc-rehab-${act.id}-btn`}
                        disabled={disabled}
                        onClick={() => onMedicalRehab?.(act.id)}
                        className="flex flex-col items-start rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-2.5 text-left transition hover:bg-rose-500/20 disabled:opacity-45 cursor-pointer"
                      >
                        <span className="text-xs font-extrabold text-rose-100 leading-snug">
                          {act.title}
                        </span>
                        <span className="mt-1 text-[11px] font-semibold text-slate-300 leading-snug">
                          {act.subtitle}
                        </span>
                        {needsProgress && (
                          <span className="mt-1 text-[10px] font-bold text-amber-300">
                            Unlocks at {act.requiresMinRecoveryPct}% recovery
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Medical & Availability Record Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl border border-white/10 bg-[#081529] p-3 text-xs">
                  <div>
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                      Availability
                    </span>
                    <span className="font-bold text-white">
                      {summary.availabilityStatus === 'fit'
                        ? 'Fit & Available'
                        : summary.availabilityStatus === 'minor_knock_playable'
                          ? 'Minor Knock (Playable)'
                          : summary.availabilityStatus === 'rehabilitating'
                            ? 'Rehabilitating'
                            : summary.availabilityStatus === 'returning_managed_minutes'
                              ? 'Managed Return'
                              : 'Unavailable (Injured)'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                      Career Injuries
                    </span>
                    <span className="font-clock font-black text-amber-300 tabular-nums">
                      {save.careerStats.injuriesSustained ?? condition.injuryHistory.length}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                      Days Out Injured
                    </span>
                    <span className="font-clock font-black text-rose-300 tabular-nums">
                      {save.careerStats.daysUnavailable ?? condition.totalDaysUnavailable}d
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                      Times Subbed Off
                    </span>
                    <span className="font-clock font-black text-sky-300 tabular-nums">
                      {save.careerStats.subbedOffCount ?? 0}
                    </span>
                  </div>
                </div>

                {condition.injuryHistory.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-[#081529] p-3 space-y-1.5">
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      Recent Medical Log
                    </span>
                    <div className="space-y-1">
                      {condition.injuryHistory.slice(0, 4).map((inj) => {
                        const isCurrentlyActive = Boolean(activeInjury && activeInjury.id === inj.id);
                        const daysLeft = isCurrentlyActive && activeInjury
                          ? Math.max(0, Math.ceil(activeInjury.estimatedDaysTotal - activeInjury.recoveryDaysCompleted))
                          : 0;
                        return (
                          <div
                            key={inj.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-200 border-b border-white/5 pb-1 last:border-b-0 last:pb-0"
                          >
                            <span className="font-bold text-white">
                              {inj.label} ({inj.severity})
                            </span>
                            <span className="text-slate-400 tabular-nums">
                              {inj.sustainedDateLabel ? `${inj.sustainedDateLabel} · ` : ''}
                              {inj.estimatedDaysTotal}d est. ·{' '}
                              {isCurrentlyActive ? `Active (${daysLeft}d left)` : 'Cleared'}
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
        )}

        {latestNotice && (
          <div
            data-testid="pc-condition-latest-notice"
            className="rounded-xl border border-sky-400/30 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-100"
          >
            {latestNotice}
          </div>
        )}
      </div>
    </section>
  );
};

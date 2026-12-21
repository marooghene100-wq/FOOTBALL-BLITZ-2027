/**
 * FOOTBALL BLITZ 2027 — Connected Career Fatigue, Recovery, Sleep & Training Attendance Engine
 *
 * Pure, deterministic helpers that integrate directly into the existing
 * PlayerCareerDevelopmentState, economy.managerTrust, life.manager, lifestyle/apartment,
 * calendar, and live match stamina systems without creating duplicate stores.
 */

import type { CareerPositionCode } from './playerCareer';
import type { TrainingCategoryId } from './playerCareerTraining';
import {
  getOverallAvailabilityStatus,
  type CareerFitnessHistoryEntry,
  type CareerInjuryRecord,
  type InjuryAvailabilityStatus,
} from './playerCareerMedicalAndSubs';

// ============================================================================
// TYPES
// ============================================================================

export type CareerPhysicalStatusLabel =
  | 'Fresh'
  | 'Well Rested'
  | 'Slightly Tired'
  | 'Tired'
  | 'Exhausted';

export type SleepChoiceKind =
  | 'early_sleep'
  | 'normal_sleep'
  | 'late_sleep'
  | 'short_sleep';

export type ClubRecoveryFacilityKind =
  | 'ice_bath'
  | 'physio_massage'
  | 'light_mobility';

export type OpenWorldActivityKind =
  | 'apartment_rest'
  | 'relaxed_walk'
  | 'recreational_football'
  | 'late_party'
  | 'late_return';

export type TrainingAbsenceReason =
  | 'unexplained'
  | 'optional'
  | 'approved_rest'
  | 'injury_rehab'
  | 'manager_approved';

export interface CareerSleepState {
  lastSleepQuality: 'optimal' | 'normal' | 'late' | 'poor';
  lastBedtimeLabel: string;
  sleptOnDay: number;
  lateNightPenaltyActive: boolean;
  pendingSleepDebt: number; // 0..25
}

export interface ManagerTrainingInstruction {
  activityCategory: TrainingCategoryId;
  label: string;
  assignedWeek: number;
  completed: boolean;
}

export type AttendanceStatusLabel =
  | 'Exemplary'
  | 'Reliable'
  | 'Under Review'
  | 'Warning Issued'
  | 'Disciplinary Risk';

export interface CareerTrainingAttendanceState {
  scheduledSessionsTotal: number;
  attendedSessions: number;
  missedOptionalSessions: number;
  unexplainedAbsences: number;
  consecutiveAbsences: number;
  consecutiveAttended: number;
  approvedRestOrRehabDays: number;
  instructionsFollowed: number;
  activeInstruction: ManagerTrainingInstruction | null;
  warningLevel: 0 | 1 | 2 | 3;
  statusLabel: AttendanceStatusLabel;
  lastManagerNote: string;
  lastSkippedDay: number | null;
}

export interface CareerConditionExtension {
  recoveryCondition: number; // 0..100
  matchSharpness: number; // 0..100 (readiness gained through matches and training)
  consecutiveMatchesPlayed: number;
  lastMatchTravelFatigue: number; // 0..10
  isInjuryRehabActive: boolean;
  activeInjury: CareerInjuryRecord | null;
  injuryHistory: CareerInjuryRecord[];
  totalDaysUnavailable: number;
  returnToPlayManagedMatches: number; // countdown of fixtures eased in on managed minutes
  fitnessHistory: CareerFitnessHistoryEntry[];
  sleepState: CareerSleepState;
  attendance: CareerTrainingAttendanceState;
  lastClubFacilityDay: number | null;
  lastOpenWorldActivityDay: number | null;
  recentConditionNotices: string[];
}

export interface PreMatchStaminaProfile {
  kickoffStamina: number; // 35..100
  staminaCeiling: number; // 60..100 (hard upper cap during match & halftime)
  staminaRegenScale: number; // 0.48..1.05
  sprintDrainPenalty: number; // 1.0..1.38
  speedScale: number; // 0.85..1.0
  accelScale: number; // 0.84..1.0
  consistencySpreadPenalty: number; // 1.0..1.26 (widens shot/pass variance gradually)
}

export interface PhysicalStatusSummary {
  status: CareerPhysicalStatusLabel;
  tone: 'emerald' | 'sky' | 'amber' | 'orange' | 'rose';
  headline: string;
  advice: string;
  expectedKickoffStamina: number;
  maxMatchStaminaCeiling: number;
  recoveryCondition: number;
  recoveryLabel: 'Optimal' | 'Good' | 'Reduced' | 'Impaired';
  matchSharpness: number;
  sharpnessLabel: 'Razor Sharp' | 'Match Ready' | 'Building' | 'Rusty';
  availabilityStatus: InjuryAvailabilityStatus;
  attendanceSummary: string;
}

// ============================================================================
// HELPERS & DEFAULTS
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function createManagerInstructionForPosition(
  position: CareerPositionCode,
  weekNumber: number
): ManagerTrainingInstruction {
  const rotation = Math.max(0, weekNumber - 1) % 3;
  if (position === 'GK') {
    const options: Array<{ activityCategory: TrainingCategoryId; label: string }> = [
      { activityCategory: 'goalkeeping', label: 'Sharp Shot-Stopping & Positioning' },
      { activityCategory: 'passing', label: 'Composed Back-Line Distribution' },
      { activityCategory: 'physical', label: 'Explosive Footwork & Conditioning' },
    ];
    const pick = options[rotation];
    return { ...pick, assignedWeek: weekNumber, completed: false };
  }
  if (position === 'CB' || position === 'LB' || position === 'RB' || position === 'CDM') {
    const options: Array<{ activityCategory: TrainingCategoryId; label: string }> = [
      { activityCategory: 'defending', label: 'Defensive Duels & Tracking Runners' },
      { activityCategory: 'passing', label: 'Clean Build-Up Passing Under Press' },
      { activityCategory: 'physical', label: 'Match Stamina & Recovery Sprints' },
    ];
    const pick = options[rotation];
    return { ...pick, assignedWeek: weekNumber, completed: false };
  }
  if (position === 'CM' || position === 'CAM') {
    const options: Array<{ activityCategory: TrainingCategoryId; label: string }> = [
      { activityCategory: 'passing', label: 'Line-Breaking Passing & Vision' },
      { activityCategory: 'dribbling', label: 'Tight-Space Ball Retention' },
      { activityCategory: 'physical', label: 'Box-to-Box Endurance Drills' },
    ];
    const pick = options[rotation];
    return { ...pick, assignedWeek: weekNumber, completed: false };
  }
  const options: Array<{ activityCategory: TrainingCategoryId; label: string }> = [
    { activityCategory: 'shooting', label: 'Clinical Finishing Inside the Box' },
    { activityCategory: 'dribbling', label: '1v1 Wing & Channel Movement' },
    { activityCategory: 'physical', label: 'Repeat Sprint Sharpness' },
  ];
  const pick = options[rotation];
  return { ...pick, assignedWeek: weekNumber, completed: false };
}

export function createDefaultSleepState(): CareerSleepState {
  return {
    lastSleepQuality: 'normal',
    lastBedtimeLabel: '23:00 (8h Proper Sleep)',
    sleptOnDay: 0,
    lateNightPenaltyActive: false,
    pendingSleepDebt: 0,
  };
}

export function createDefaultAttendanceState(
  position: CareerPositionCode = 'ST',
  weekNumber: number = 1
): CareerTrainingAttendanceState {
  return {
    scheduledSessionsTotal: 0,
    attendedSessions: 0,
    missedOptionalSessions: 0,
    unexplainedAbsences: 0,
    consecutiveAbsences: 0,
    consecutiveAttended: 0,
    approvedRestOrRehabDays: 0,
    instructionsFollowed: 0,
    activeInstruction: createManagerInstructionForPosition(position, weekNumber),
    warningLevel: 0,
    statusLabel: 'Reliable',
    lastManagerNote: 'Training attendance in good standing. Keep showing up sharp.',
    lastSkippedDay: null,
  };
}

export function createDefaultConditionExtension(
  position: CareerPositionCode = 'ST',
  weekNumber: number = 1
): CareerConditionExtension {
  return {
    recoveryCondition: 90,
    matchSharpness: 74,
    consecutiveMatchesPlayed: 0,
    lastMatchTravelFatigue: 0,
    isInjuryRehabActive: false,
    activeInjury: null,
    injuryHistory: [],
    totalDaysUnavailable: 0,
    returnToPlayManagedMatches: 0,
    fitnessHistory: [],
    sleepState: createDefaultSleepState(),
    attendance: createDefaultAttendanceState(position, weekNumber),
    lastClubFacilityDay: null,
    lastOpenWorldActivityDay: null,
    recentConditionNotices: [],
  };
}

export function normalizeConditionExtension(
  raw: Partial<CareerConditionExtension> | null | undefined,
  position: CareerPositionCode = 'ST',
  weekNumber: number = 1
): CareerConditionExtension {
  const def = createDefaultConditionExtension(position, weekNumber);
  if (!raw || typeof raw !== 'object') return def;

  const rawSleep = raw.sleepState;
  const sleepState: CareerSleepState = {
    lastSleepQuality:
      rawSleep?.lastSleepQuality === 'optimal' ||
      rawSleep?.lastSleepQuality === 'normal' ||
      rawSleep?.lastSleepQuality === 'late' ||
      rawSleep?.lastSleepQuality === 'poor'
        ? rawSleep.lastSleepQuality
        : def.sleepState.lastSleepQuality,
    lastBedtimeLabel:
      typeof rawSleep?.lastBedtimeLabel === 'string' && rawSleep.lastBedtimeLabel.trim()
        ? rawSleep.lastBedtimeLabel
        : def.sleepState.lastBedtimeLabel,
    sleptOnDay:
      typeof rawSleep?.sleptOnDay === 'number' && Number.isFinite(rawSleep.sleptOnDay)
        ? Math.max(0, Math.round(rawSleep.sleptOnDay))
        : 0,
    lateNightPenaltyActive: Boolean(rawSleep?.lateNightPenaltyActive),
    pendingSleepDebt:
      typeof rawSleep?.pendingSleepDebt === 'number' && Number.isFinite(rawSleep.pendingSleepDebt)
        ? clamp(Math.round(rawSleep.pendingSleepDebt), 0, 25)
        : 0,
  };

  const rawAtt = raw.attendance;
  const warningLevel: 0 | 1 | 2 | 3 =
    rawAtt?.warningLevel === 1 || rawAtt?.warningLevel === 2 || rawAtt?.warningLevel === 3
      ? rawAtt.warningLevel
      : 0;
  const attendance: CareerTrainingAttendanceState = {
    scheduledSessionsTotal: Math.max(0, Math.round(rawAtt?.scheduledSessionsTotal ?? 0)),
    attendedSessions: Math.max(0, Math.round(rawAtt?.attendedSessions ?? 0)),
    missedOptionalSessions: Math.max(0, Math.round(rawAtt?.missedOptionalSessions ?? 0)),
    unexplainedAbsences: Math.max(0, Math.round(rawAtt?.unexplainedAbsences ?? 0)),
    consecutiveAbsences: Math.max(0, Math.round(rawAtt?.consecutiveAbsences ?? 0)),
    consecutiveAttended: Math.max(0, Math.round(rawAtt?.consecutiveAttended ?? 0)),
    approvedRestOrRehabDays: Math.max(0, Math.round(rawAtt?.approvedRestOrRehabDays ?? 0)),
    instructionsFollowed: Math.max(0, Math.round(rawAtt?.instructionsFollowed ?? 0)),
    activeInstruction:
      rawAtt?.activeInstruction && typeof rawAtt.activeInstruction.label === 'string'
        ? {
            activityCategory: rawAtt.activeInstruction.activityCategory,
            label: rawAtt.activeInstruction.label,
            assignedWeek: Math.max(1, Math.round(rawAtt.activeInstruction.assignedWeek ?? weekNumber)),
            completed: Boolean(rawAtt.activeInstruction.completed),
          }
        : createManagerInstructionForPosition(position, weekNumber),
    warningLevel,
    statusLabel: deriveAttendanceStatusLabel(
      warningLevel,
      Math.max(0, Math.round(rawAtt?.attendedSessions ?? 0)),
      Math.max(0, Math.round(rawAtt?.unexplainedAbsences ?? 0))
    ),
    lastManagerNote:
      typeof rawAtt?.lastManagerNote === 'string' && rawAtt.lastManagerNote.trim()
        ? rawAtt.lastManagerNote
        : def.attendance.lastManagerNote,
    lastSkippedDay:
      typeof rawAtt?.lastSkippedDay === 'number' && Number.isFinite(rawAtt.lastSkippedDay)
        ? Math.round(rawAtt.lastSkippedDay)
        : null,
  };

  const normalizedActiveInjury: CareerInjuryRecord | null =
    raw.activeInjury &&
    typeof raw.activeInjury === 'object' &&
    typeof raw.activeInjury.id === 'string' &&
    typeof raw.activeInjury.label === 'string'
      ? {
          ...raw.activeInjury,
          estimatedDaysTotal: Math.max(1, Math.round(raw.activeInjury.estimatedDaysTotal ?? 5)),
          recoveryDaysCompleted: Math.max(0, Number(raw.activeInjury.recoveryDaysCompleted ?? 0)),
          recoveryProgressPct: clamp(Math.round(raw.activeInjury.recoveryProgressPct ?? 0), 0, 100),
          rehabSessionsCompleted: Math.max(0, Math.round(raw.activeInjury.rehabSessionsCompleted ?? 0)),
          lastRehabDay:
            typeof raw.activeInjury.lastRehabDay === 'number' && Number.isFinite(raw.activeInjury.lastRehabDay)
              ? Math.round(raw.activeInjury.lastRehabDay)
              : null,
        }
      : null;

  const normalizedInjuryHistory: CareerInjuryRecord[] = Array.isArray(raw.injuryHistory)
    ? raw.injuryHistory
        .filter((item): item is CareerInjuryRecord => Boolean(item && typeof item.id === 'string'))
        .slice(0, 30)
    : [];

  const normalizedFitnessHistory: CareerFitnessHistoryEntry[] = Array.isArray(raw.fitnessHistory)
    ? raw.fitnessHistory
        .filter((h): h is CareerFitnessHistoryEntry => Boolean(h && typeof h.day === 'number'))
        .slice(-28)
    : [];

  const derivedRehabActive = normalizedActiveInjury
    ? !normalizedActiveInjury.canPlayWithKnock
    : Boolean(raw.isInjuryRehabActive);

  return {
    recoveryCondition:
      typeof raw.recoveryCondition === 'number' && Number.isFinite(raw.recoveryCondition)
        ? clamp(Math.round(raw.recoveryCondition), 10, 100)
        : def.recoveryCondition,
    matchSharpness:
      typeof raw.matchSharpness === 'number' && Number.isFinite(raw.matchSharpness)
        ? clamp(Math.round(raw.matchSharpness), 20, 100)
        : def.matchSharpness,
    consecutiveMatchesPlayed:
      typeof raw.consecutiveMatchesPlayed === 'number' && Number.isFinite(raw.consecutiveMatchesPlayed)
        ? clamp(Math.round(raw.consecutiveMatchesPlayed), 0, 20)
        : 0,
    lastMatchTravelFatigue:
      typeof raw.lastMatchTravelFatigue === 'number' && Number.isFinite(raw.lastMatchTravelFatigue)
        ? clamp(Math.round(raw.lastMatchTravelFatigue), 0, 12)
        : 0,
    isInjuryRehabActive: derivedRehabActive,
    activeInjury: normalizedActiveInjury,
    injuryHistory: normalizedInjuryHistory,
    totalDaysUnavailable:
      typeof raw.totalDaysUnavailable === 'number' && Number.isFinite(raw.totalDaysUnavailable)
        ? Math.max(0, Math.round(raw.totalDaysUnavailable))
        : 0,
    returnToPlayManagedMatches:
      typeof raw.returnToPlayManagedMatches === 'number' && Number.isFinite(raw.returnToPlayManagedMatches)
        ? clamp(Math.round(raw.returnToPlayManagedMatches), 0, 6)
        : 0,
    fitnessHistory: normalizedFitnessHistory,
    sleepState,
    attendance,
    lastClubFacilityDay:
      typeof raw.lastClubFacilityDay === 'number' && Number.isFinite(raw.lastClubFacilityDay)
        ? Math.round(raw.lastClubFacilityDay)
        : null,
    lastOpenWorldActivityDay:
      typeof raw.lastOpenWorldActivityDay === 'number' && Number.isFinite(raw.lastOpenWorldActivityDay)
        ? Math.round(raw.lastOpenWorldActivityDay)
        : null,
    recentConditionNotices: Array.isArray(raw.recentConditionNotices)
      ? raw.recentConditionNotices.filter((s): s is string => typeof s === 'string').slice(0, 6)
      : [],
  };
}

export function deriveAttendanceStatusLabel(
  warningLevel: 0 | 1 | 2 | 3,
  attendedSessions: number,
  unexplainedAbsences: number
): AttendanceStatusLabel {
  if (warningLevel >= 3) return 'Disciplinary Risk';
  if (warningLevel === 2) return 'Warning Issued';
  if (warningLevel === 1) return 'Under Review';
  if (attendedSessions >= 4 && unexplainedAbsences === 0) return 'Exemplary';
  return 'Reliable';
}

// ============================================================================
// 1. PHYSICAL STATUS & PRE-MATCH STAMINA PROFILE
// ============================================================================

/**
 * Maps Career Fatigue, Fitness & Recovery Condition into the 5 clear physical statuses:
 * Fresh, Well Rested, Slightly Tired, Tired, Exhausted.
 */
export function getCareerPhysicalStatusLabel(
  fitness: number,
  fatigue: number,
  recoveryCondition: number = 85
): CareerPhysicalStatusLabel {
  const f = clamp(fatigue, 0, 100);
  const fit = clamp(fitness, 0, 100);
  const rec = clamp(recoveryCondition, 0, 100);

  if (f >= 70 || fit < 52) return 'Exhausted';
  if (f >= 48 || fit < 68) return 'Tired';
  if (f >= 26 || fit < 80 || rec < 58) return 'Slightly Tired';
  if (f <= 12 && fit >= 90 && rec >= 78) return 'Fresh';
  return 'Well Rested';
}

/**
 * Computes how Career Fatigue & Recovery Condition scale live Match Stamina and performance.
 * Penalties are smooth and progressive: slightly tired players remain effective,
 * tired players feel heavier late in halves, and exhausted players struggle over 90 minutes.
 * Permanent attributes and OVR are NEVER altered.
 */
export function computePreMatchStaminaProfile(
  fitness: number,
  fatigue: number,
  recoveryCondition: number = 85,
  matchSharpness: number = 75,
  hasMinorKnock: boolean = false
): PreMatchStaminaProfile {
  const fit = clamp(Math.round(fitness), 35, 100);
  const fat = clamp(Math.round(fatigue), 0, 100);
  const rec = clamp(Math.round(recoveryCondition), 10, 100);
  const sharp = clamp(Math.round(matchSharpness), 20, 100);

  // Career fatigue & impaired recovery lower the maximum effective stamina ceiling for the match
  const fatigueCeilingDrop = Math.max(0, fat - 10) * 0.42;
  const recoveryCeilingDrop = Math.max(0, 72 - rec) * 0.16;
  const knockCeilingDrop = hasMinorKnock ? 6 : 0;
  const staminaCeiling = clamp(
    Math.round(100 - fatigueCeilingDrop - recoveryCeilingDrop - knockCeilingDrop),
    56,
    100
  );

  // Kickoff stamina respects both current fitness and career-fatigue ceiling
  const kickoffStamina = clamp(Math.min(fit, staminaCeiling), 35, 100);

  // Recovery between intense sprints slows gradually as career fatigue increases or fitness is low
  const fitnessRegenMod = (fit - 78) * 0.0022;
  const staminaRegenScale =
    Math.round(
      clamp(
        1.0 + fitnessRegenMod - Math.max(0, fat - 14) * 0.0055 - Math.max(0, 75 - rec) * 0.0022,
        0.48,
        1.08
      ) * 1000
    ) / 1000;

  // Sprinting becomes progressively less sustainable when entering a match tired or carrying a knock
  const sprintDrainPenalty =
    Math.round(
      clamp(
        1.0 +
          Math.max(0, fat - 16) * 0.0034 +
          Math.max(0, 70 - rec) * 0.0015 +
          (hasMinorKnock ? 0.06 : 0),
        1.0,
        1.28
      ) * 1000
    ) / 1000;

  // Gradual speed & acceleration sharpness scaling (never renders player useless)
  const sharpnessMod = (sharp - 72) * 0.0008; // -0.04 to +0.022
  const knockSpeedDrop = hasMinorKnock ? 0.035 : 0;
  const effectiveLoad = clamp((Math.max(0, fat - 18) * 0.72 + Math.max(0, 82 - fit) * 0.42) / 100, 0, 1);
  const speedScale =
    Math.round(clamp(1.0 - effectiveLoad * 0.13 + sharpnessMod - knockSpeedDrop, 0.84, 1.02) * 1000) /
    1000;
  const accelScale =
    Math.round(clamp(1.0 - effectiveLoad * 0.15 + sharpnessMod - knockSpeedDrop, 0.82, 1.02) * 1000) /
    1000;
  const consistencySpreadPenalty =
    Math.round(
      clamp(1.0 + effectiveLoad * 0.24 + Math.max(0, 62 - sharp) * 0.003, 1.0, 1.28) * 1000
    ) / 1000;

  return {
    kickoffStamina,
    staminaCeiling,
    staminaRegenScale,
    sprintDrainPenalty,
    speedScale,
    accelScale,
    consistencySpreadPenalty,
  };
}

export function getPhysicalStatusSummary(params: {
  fitness: number;
  fatigue: number;
  condition?: Partial<CareerConditionExtension> | null;
}): PhysicalStatusSummary {
  const ext = normalizeConditionExtension(params.condition);
  const status = getCareerPhysicalStatusLabel(params.fitness, params.fatigue, ext.recoveryCondition);
  const hasMinorKnock = Boolean(ext.activeInjury && ext.activeInjury.canPlayWithKnock);
  const profile = computePreMatchStaminaProfile(
    params.fitness,
    params.fatigue,
    ext.recoveryCondition,
    ext.matchSharpness,
    hasMinorKnock
  );

  const recoveryLabel: PhysicalStatusSummary['recoveryLabel'] =
    ext.recoveryCondition >= 82
      ? 'Optimal'
      : ext.recoveryCondition >= 64
        ? 'Good'
        : ext.recoveryCondition >= 44
          ? 'Reduced'
          : 'Impaired';

  const sharpnessLabel: PhysicalStatusSummary['sharpnessLabel'] =
    ext.matchSharpness >= 84
      ? 'Razor Sharp'
      : ext.matchSharpness >= 68
        ? 'Match Ready'
        : ext.matchSharpness >= 50
          ? 'Building'
          : 'Rusty';

  const availabilityStatus = getOverallAvailabilityStatus({
    activeInjury: ext.activeInjury,
    returnToPlayManagedMatches: ext.returnToPlayManagedMatches,
  });

  const att = ext.attendance;
  const attendanceSummary =
    att.scheduledSessionsTotal === 0
      ? `${att.statusLabel} · Ready for club schedule`
      : `${att.statusLabel} (${att.attendedSessions}/${att.scheduledSessionsTotal} attended${
          att.unexplainedAbsences > 0 ? `, ${att.unexplainedAbsences} skipped` : ''
        })`;

  const shared = {
    expectedKickoffStamina: profile.kickoffStamina,
    maxMatchStaminaCeiling: profile.staminaCeiling,
    recoveryCondition: ext.recoveryCondition,
    recoveryLabel,
    matchSharpness: ext.matchSharpness,
    sharpnessLabel,
    availabilityStatus,
    attendanceSummary,
  };

  if (ext.activeInjury && !ext.activeInjury.canPlayWithKnock) {
    return {
      status,
      tone: 'rose',
      headline: `Out injured (${ext.activeInjury.label}) — ${ext.activeInjury.recoveryProgressPct}% recovered.`,
      advice: 'Complete daily Club Medical Centre rehabilitation sessions to return safely.',
      ...shared,
    };
  }

  switch (status) {
    case 'Fresh':
      return {
        status,
        tone: 'emerald',
        headline: 'Full match sharpness and explosive stamina reserves.',
        advice: 'Ready for high-intensity training or a full 90-minute match.',
        ...shared,
      };
    case 'Well Rested':
      return {
        status,
        tone: 'sky',
        headline: 'Good physical condition with steady match-long endurance.',
        advice: 'Normal training and proper overnight sleep will keep you sharp.',
        ...shared,
      };
    case 'Slightly Tired':
      return {
        status,
        tone: 'amber',
        headline: 'Mild multi-day load — sprints fade a little earlier late in halves.',
        advice: 'Use light sessions, club recovery facilities, or early sleep before matchday.',
        ...shared,
      };
    case 'Tired':
      return {
        status,
        tone: 'orange',
        headline: 'Noticeable fatigue lowering effective stamina ceiling and sprint recovery.',
        advice: 'Schedule a full rest day, physio session, and early sleep to bounce back.',
        ...shared,
      };
    default:
      return {
        status: 'Exhausted',
        tone: 'rose',
        headline: 'Heavy accumulated fatigue — struggling to sustain 90-minute intensity.',
        advice: 'Prioritise full rest, early sleep, and avoid demanding off-pitch activities.',
        ...shared,
      };
  }
}

// ============================================================================
// 2. POST-MATCH FATIGUE (MINUTES + CONSECUTIVE MATCHES + TRAVEL)
// ============================================================================

export function computePostMatchFatigueBreakdown(params: {
  minutesPlayed: number;
  enduranceStat: number;
  consecutiveMatchesBefore: number;
  isAwayMatch?: boolean;
  isInternational?: boolean;
  recoveryCondition?: number;
}): {
  baseFatigueGain: number;
  consecutiveMatchExtra: number;
  travelFatigue: number;
  totalFatigueGain: number;
  fitnessCost: number;
  nextConsecutiveMatches: number;
  notice: string;
} {
  const minsRatio = clamp(params.minutesPlayed / 90, 0.15, 1.0);
  const enduranceMitigation = clamp(1 - (params.enduranceStat - 70) * 0.006, 0.82, 1.1);

  const baseFatigueGain = clamp(Math.round((18 * minsRatio + 4) * enduranceMitigation), 6, 24);
  const nextConsecutiveMatches =
    params.minutesPlayed >= 30 ? clamp(params.consecutiveMatchesBefore + 1, 1, 15) : params.consecutiveMatchesBefore;

  // Consecutive matches accumulate extra physical strain
  const consecutiveMatchExtra =
    nextConsecutiveMatches >= 4
      ? 8
      : nextConsecutiveMatches === 3
        ? 5
        : nextConsecutiveMatches === 2
          ? 3
          : 0;

  // Travel fatigue for away / international fixtures
  const travelFatigue = params.isInternational ? 6 : params.isAwayMatch ? 3 : 0;

  const rec = clamp(params.recoveryCondition ?? 85, 10, 100);
  const poorRecoveryExtra = rec < 55 ? 3 : rec < 70 ? 1 : 0;

  const totalFatigueGain = clamp(
    baseFatigueGain + consecutiveMatchExtra + travelFatigue + poorRecoveryExtra,
    6,
    36
  );

  const fitnessCost = clamp(
    Math.round((16 * minsRatio + 4) * enduranceMitigation) +
      Math.floor(consecutiveMatchExtra * 0.6) +
      Math.floor(travelFatigue * 0.5),
    5,
    28
  );

  const parts: string[] = [`+${baseFatigueGain}% match load`];
  if (consecutiveMatchExtra > 0) {
    parts.push(`+${consecutiveMatchExtra}% run of ${nextConsecutiveMatches} consecutive matches`);
  }
  if (travelFatigue > 0) {
    parts.push(
      `+${travelFatigue}% ${params.isInternational ? 'international' : 'away'} travel`
    );
  }

  return {
    baseFatigueGain,
    consecutiveMatchExtra,
    travelFatigue,
    totalFatigueGain,
    fitnessCost,
    nextConsecutiveMatches,
    notice: `Post-match physical load: ${parts.join(', ')}.`,
  };
}

// ============================================================================
// 3. SLEEP RECOVERY (CONNECTED TO APARTMENT / LIFESTYLE)
// ============================================================================

export function applySleepRecoveryToCondition(params: {
  fitness: number;
  fatigue: number;
  condition: CareerConditionExtension;
  sleepChoice: SleepChoiceKind;
  absoluteDay: number;
  apartmentComfortBonus?: number; // 0..3 based on owned home/apartment tier
  isMatchTomorrow?: boolean;
}): {
  executed: boolean;
  fitness: number;
  fatigue: number;
  condition: CareerConditionExtension;
  fatigueDelta: number;
  recoveryConditionDelta: number;
  message: string;
} {
  const { fitness, fatigue, condition, sleepChoice, absoluteDay } = params;
  if (condition.sleepState.sleptOnDay === absoluteDay) {
    return {
      executed: false,
      fitness,
      fatigue,
      condition,
      fatigueDelta: 0,
      recoveryConditionDelta: 0,
      message: 'You already set tonight’s sleep routine. Advance to the next day for your next rest cycle.',
    };
  }

  const comfortBonus = clamp(Math.round(params.apartmentComfortBonus ?? 0), 0, 3);
  const latePenaltyActive = condition.sleepState.lateNightPenaltyActive;
  const loadScale = fatigue >= 60 ? 1.15 : fatigue >= 30 ? 1.0 : 0.78;

  let baseFatigueRelief = 0;
  let fitnessGain = 0;
  let recDelta = 0;
  let nextSleepDebt = condition.sleepState.pendingSleepDebt;
  let nextLatePenalty = false;
  let quality: CareerSleepState['lastSleepQuality'] = 'normal';
  let bedtimeLabel = '23:00 (8h Proper Sleep)';
  let message = '';

  switch (sleepChoice) {
    case 'early_sleep': {
      quality = latePenaltyActive ? 'normal' : 'optimal';
      bedtimeLabel = '22:00 (9h Early Recovery Sleep)';
      const rawRelief = Math.round((12 + comfortBonus) * loadScale);
      baseFatigueRelief = latePenaltyActive ? Math.max(4, Math.round(rawRelief * 0.55)) : rawRelief;
      fitnessGain = latePenaltyActive ? 4 : 7 + Math.min(2, comfortBonus);
      recDelta = latePenaltyActive ? 5 : 12 + comfortBonus;
      nextSleepDebt = Math.max(0, nextSleepDebt - 10);
      nextLatePenalty = false;
      message = latePenaltyActive
        ? `Early sleep helped settle your schedule, though last night's late outing cut recovery quality (Fatigue -${baseFatigueRelief}%).`
        : `Deep 9-hour sleep at home restored your body noticeably (Fatigue -${baseFatigueRelief}%, Recovery +${recDelta}%).`;
      break;
    }
    case 'normal_sleep': {
      quality = latePenaltyActive ? 'late' : 'normal';
      bedtimeLabel = '23:00 (8h Normal Sleep)';
      const rawRelief = Math.round((8 + Math.floor(comfortBonus * 0.7)) * loadScale);
      baseFatigueRelief = latePenaltyActive ? Math.max(3, Math.round(rawRelief * 0.5)) : rawRelief;
      fitnessGain = latePenaltyActive ? 3 : 5;
      recDelta = latePenaltyActive ? 2 : 7 + Math.floor(comfortBonus * 0.5);
      nextSleepDebt = Math.max(0, nextSleepDebt - 6);
      nextLatePenalty = false;
      message = latePenaltyActive
        ? `You got 8 hours of sleep, but your earlier late night reduced overnight recovery (Fatigue -${baseFatigueRelief}%).`
        : `Solid 8-hour sleep supported steady overnight recovery (Fatigue -${baseFatigueRelief}%, Recovery +${recDelta}%).`;
      break;
    }
    case 'late_sleep': {
      quality = 'late';
      bedtimeLabel = '01:30 (5.5h Late Night)';
      baseFatigueRelief = fatigue > 15 ? 2 : 0;
      fitnessGain = 0;
      recDelta = -9;
      nextSleepDebt = clamp(nextSleepDebt + 7, 0, 25);
      nextLatePenalty = true;
      message = params.isMatchTomorrow
        ? 'Staying up until 01:30 the night before a match dulled your overnight recovery and sharpness.'
        : 'Late bedtime limited overnight recovery and lowered tomorrow’s recovery condition.';
      break;
    }
    case 'short_sleep': {
      quality = 'poor';
      bedtimeLabel = '03:00 (4h Short Sleep)';
      baseFatigueRelief = -2; // Net +2 fatigue from poor rest
      fitnessGain = -2;
      recDelta = -15;
      nextSleepDebt = clamp(nextSleepDebt + 12, 0, 25);
      nextLatePenalty = true;
      message = params.isMatchTomorrow
        ? 'Severe lack of sleep before matchday left your legs heavy and recovery impaired!'
        : 'Insufficient 4-hour sleep disrupted recovery and left you feeling sluggish.';
      break;
    }
  }

  const nextFatigue = clamp(fatigue - baseFatigueRelief, 0, 100);
  const actualFatigueDelta = nextFatigue - fatigue;
  const nextFitness = clamp(fitness + fitnessGain, 25, 100);
  const nextRecoveryCondition = clamp(condition.recoveryCondition + recDelta, 15, 100);

  return {
    executed: true,
    fitness: nextFitness,
    fatigue: nextFatigue,
    fatigueDelta: actualFatigueDelta,
    recoveryConditionDelta: nextRecoveryCondition - condition.recoveryCondition,
    condition: {
      ...condition,
      recoveryCondition: nextRecoveryCondition,
      sleepState: {
        lastSleepQuality: quality,
        lastBedtimeLabel: bedtimeLabel,
        sleptOnDay: absoluteDay,
        lateNightPenaltyActive: nextLatePenalty,
        pendingSleepDebt: nextSleepDebt,
      },
      recentConditionNotices: [message, ...condition.recentConditionNotices].slice(0, 6),
    },
    message,
  };
}

// ============================================================================
// 4. CLUB RECOVERY FACILITIES (MODERATE RECOVERY — LESS THAN FULL REST DAY)
// ============================================================================

export function applyClubFacilityRecoveryToCondition(params: {
  fitness: number;
  fatigue: number;
  condition: CareerConditionExtension;
  facility: ClubRecoveryFacilityKind;
  absoluteDay: number;
}): {
  executed: boolean;
  fitness: number;
  fatigue: number;
  condition: CareerConditionExtension;
  fatigueDelta: number;
  fitnessDelta: number;
  message: string;
} {
  const { fitness, fatigue, condition, facility, absoluteDay } = params;
  if (condition.lastClubFacilityDay === absoluteDay) {
    return {
      executed: false,
      fitness,
      fatigue,
      condition,
      fatigueDelta: 0,
      fitnessDelta: 0,
      message: 'You already used club recovery facilities today. Rest overnight before another treatment.',
    };
  }

  const recQualityScale = clamp(0.75 + condition.recoveryCondition / 320, 0.78, 1.06);
  const highFatigueScale = fatigue >= 50 ? 1.1 : fatigue >= 25 ? 0.95 : 0.72;

  let rawFatigueDrop = 7;
  let rawFitnessGain = 5;
  let recGain = 6;
  let label = 'Club Recovery';

  switch (facility) {
    case 'ice_bath':
      label = 'Cryo & Ice Bath';
      rawFatigueDrop = 9;
      rawFitnessGain = 5;
      recGain = 7;
      break;
    case 'physio_massage':
      label = 'Club Physio & Sports Massage';
      rawFatigueDrop = 10;
      rawFitnessGain = 6;
      recGain = 9;
      break;
    case 'light_mobility':
      label = 'Light Mobility & Stretch Session';
      rawFatigueDrop = 7;
      rawFitnessGain = 4;
      recGain = 5;
      break;
  }

  // Strictly moderate compared to a full rest day (never instant 0% fatigue)
  const fatigueDrop = clamp(Math.round(rawFatigueDrop * recQualityScale * highFatigueScale), 4, 12);
  const fitnessGain = clamp(Math.round(rawFitnessGain * recQualityScale), 3, 8);
  const nextFatigue = clamp(fatigue - fatigueDrop, 0, 100);
  const nextFitness = clamp(fitness + fitnessGain, 25, 100);
  const nextRec = clamp(condition.recoveryCondition + recGain, 15, 100);

  const message = `${label} eased muscle soreness (Fatigue ${nextFatigue - fatigue}%, Fitness +${nextFitness - fitness}%).`;

  return {
    executed: true,
    fitness: nextFitness,
    fatigue: nextFatigue,
    fatigueDelta: nextFatigue - fatigue,
    fitnessDelta: nextFitness - fitness,
    condition: {
      ...condition,
      recoveryCondition: nextRec,
      lastClubFacilityDay: absoluteDay,
      recentConditionNotices: [message, ...condition.recentConditionNotices].slice(0, 6),
    },
    message,
  };
}

// ============================================================================
// 5. OPEN-WORLD / PERSONAL LIFE ACTIVITIES & FATIGUE
// ============================================================================

export function applyOpenWorldActivityToCondition(params: {
  fitness: number;
  fatigue: number;
  condition: CareerConditionExtension;
  activity: OpenWorldActivityKind;
  absoluteDay: number;
  isMatchToday?: boolean;
  isMatchTomorrow?: boolean;
}): {
  executed: boolean;
  fitness: number;
  fatigue: number;
  condition: CareerConditionExtension;
  fatigueDelta: number;
  moraleDelta: number;
  managerTrustDelta: number;
  message: string;
} {
  const { fitness, fatigue, condition, activity, absoluteDay } = params;

  if (params.isMatchToday && (activity === 'late_party' || activity === 'recreational_football')) {
    return {
      executed: false,
      fitness,
      fatigue,
      condition,
      fatigueDelta: 0,
      moraleDelta: 0,
      managerTrustDelta: 0,
      message: 'Matchday focus comes first — avoid heavy off-pitch exertion before kickoff.',
    };
  }

  if (condition.lastOpenWorldActivityDay === absoluteDay) {
    return {
      executed: false,
      fitness,
      fatigue,
      condition,
      fatigueDelta: 0,
      moraleDelta: 0,
      managerTrustDelta: 0,
      message: 'You already completed an off-pitch activity today. Advance Day for a fresh schedule.',
    };
  }

  let fatigueDelta = 0;
  let fitnessDelta = 0;
  let recDelta = 0;
  let moraleDelta = 0;
  let managerTrustDelta = 0;
  let triggerLatePenalty = condition.sleepState.lateNightPenaltyActive;
  let message = '';

  switch (activity) {
    case 'apartment_rest':
      fatigueDelta = fatigue >= 20 ? -5 : -2;
      fitnessDelta = 3;
      recDelta = 6;
      moraleDelta = 2;
      message = 'Quiet recovery time at your apartment helped calm your legs and lift recovery condition.';
      break;
    case 'relaxed_walk':
      fatigueDelta = 0; // Very little to zero physical cost
      fitnessDelta = 0;
      recDelta = 2;
      moraleDelta = 3;
      message = 'A relaxed walk around the city cleared your head with virtually no physical drain.';
      break;
    case 'recreational_football':
      fatigueDelta = 8;
      fitnessDelta = -3;
      recDelta = -4;
      moraleDelta = 4;
      if (params.isMatchTomorrow) {
        managerTrustDelta = -1;
        message =
          'Playing an intense park kickabout the day before a match added +8% fatigue — coaches prefer fresh legs before kickoff.';
      } else {
        message = 'An energetic recreational football game boosted spirits but added +8% fatigue.';
      }
      break;
    case 'late_party':
      fatigueDelta = 7;
      fitnessDelta = -4;
      recDelta = -15;
      moraleDelta = 3;
      triggerLatePenalty = true;
      if (params.isMatchTomorrow) {
        managerTrustDelta = -3;
        message =
          'Late-night partying before matchday! Your recovery is impaired, tomorrow’s sleep quality will suffer, and the manager is unhappy.';
      } else {
        message =
          'A late night out lifted mood briefly, but impaired recovery condition and will reduce tonight’s sleep quality.';
      }
      break;
    case 'late_return':
      fatigueDelta = 4;
      fitnessDelta = -2;
      recDelta = -9;
      moraleDelta = 1;
      triggerLatePenalty = true;
      message = params.isMatchTomorrow
        ? 'Returning home late before a match disrupted your sleep routine and lowered morning sharpness.'
        : 'Returning home late reduced overnight recovery quality.';
      break;
  }

  const nextFatigue = clamp(fatigue + fatigueDelta, 0, 100);
  const nextFitness = clamp(fitness + fitnessDelta, 25, 100);
  const nextRec = clamp(condition.recoveryCondition + recDelta, 15, 100);

  return {
    executed: true,
    fitness: nextFitness,
    fatigue: nextFatigue,
    fatigueDelta: nextFatigue - fatigue,
    moraleDelta,
    managerTrustDelta,
    condition: {
      ...condition,
      recoveryCondition: nextRec,
      lastOpenWorldActivityDay: absoluteDay,
      sleepState: {
        ...condition.sleepState,
        lateNightPenaltyActive: triggerLatePenalty,
      },
      recentConditionNotices: [message, ...condition.recentConditionNotices].slice(0, 6),
    },
    message,
  };
}

// ============================================================================
// 6. MANAGER TRAINING ATTENDANCE SYSTEM
// ============================================================================

export function recordAttendedTrainingOnCondition(params: {
  condition: CareerConditionExtension;
  activityCategory: TrainingCategoryId;
  qualityScore: number;
  weekNumber: number;
  position: CareerPositionCode;
}): {
  condition: CareerConditionExtension;
  managerTrustBonus: number;
  managerRelationshipBonus: number;
  followedInstruction: boolean;
  notice: string | null;
} {
  const att = params.condition.attendance;
  const nextScheduled = att.scheduledSessionsTotal + 1;
  const nextAttended = att.attendedSessions + 1;
  const nextConsecutiveAttended = att.consecutiveAttended + 1;

  const activeInst =
    att.activeInstruction ?? createManagerInstructionForPosition(params.position, params.weekNumber);
  const followedInstruction =
    !activeInst.completed && activeInst.activityCategory === params.activityCategory;

  const nextInstruction: ManagerTrainingInstruction = followedInstruction
    ? { ...activeInst, completed: true }
    : activeInst;

  // Consistent attendance reduces prior warning level gradually
  let nextWarning = att.warningLevel;
  if (nextWarning > 0 && nextConsecutiveAttended >= 2) {
    nextWarning = Math.max(0, nextWarning - 1) as 0 | 1 | 2 | 3;
  }

  let managerTrustBonus = 0;
  let managerRelationshipBonus = 0;
  let note = 'Attended scheduled club training and maintained strong habits.';
  let notice: string | null = null;

  if (followedInstruction) {
    managerTrustBonus += 2;
    managerRelationshipBonus += 2;
    note = `Followed the manager's training focus (${activeInst.label}) — manager confidence increased.`;
    notice = note;
  } else if (nextConsecutiveAttended >= 3 && nextConsecutiveAttended % 3 === 0) {
    managerTrustBonus += 1;
    managerRelationshipBonus += 1;
    note = `Consistent training attendance (${nextAttended}/${nextScheduled}) has impressed the coaching staff.`;
    notice = note;
  } else if (att.warningLevel > 0 && nextWarning < att.warningLevel) {
    note = 'Back on the training pitch — your manager noted the improved commitment.';
    notice = note;
  }

  const nextAttendance: CareerTrainingAttendanceState = {
    ...att,
    scheduledSessionsTotal: nextScheduled,
    attendedSessions: nextAttended,
    consecutiveAbsences: 0,
    consecutiveAttended: nextConsecutiveAttended,
    instructionsFollowed: att.instructionsFollowed + (followedInstruction ? 1 : 0),
    activeInstruction: nextInstruction,
    warningLevel: nextWarning,
    statusLabel: deriveAttendanceStatusLabel(nextWarning, nextAttended, att.unexplainedAbsences),
    lastManagerNote: note,
  };

  return {
    condition: {
      ...params.condition,
      attendance: nextAttendance,
      recentConditionNotices: notice
        ? [notice, ...params.condition.recentConditionNotices].slice(0, 6)
        : params.condition.recentConditionNotices,
    },
    managerTrustBonus,
    managerRelationshipBonus,
    followedInstruction,
    notice,
  };
}

export function evaluateTrainingAbsenceOnCondition(params: {
  condition: CareerConditionExtension;
  reason: TrainingAbsenceReason;
  absoluteDay: number;
}): {
  condition: CareerConditionExtension;
  managerTrustDelta: number;
  managerRelationshipDelta: number;
  warningIssued: boolean;
  notice: string;
} {
  const att = params.condition.attendance;

  // NEVER punish legitimate rest days, approved recovery, injury rehab, or manager-approved absences
  if (
    params.reason === 'approved_rest' ||
    params.reason === 'injury_rehab' ||
    params.reason === 'manager_approved' ||
    params.condition.isInjuryRehabActive
  ) {
    const labelMap: Record<string, string> = {
      approved_rest: 'Approved recovery day — the manager supports protecting your match sharpness.',
      injury_rehab: 'Medical rehabilitation day — excused from pitch training with full manager backing.',
      manager_approved: 'Manager-approved absence — no impact on your squad standing or trust.',
    };
    const note = labelMap[params.reason] ?? labelMap.approved_rest;
    const nextAttendance: CareerTrainingAttendanceState = {
      ...att,
      approvedRestOrRehabDays: att.approvedRestOrRehabDays + 1,
      lastManagerNote: note,
    };
    return {
      condition: {
        ...params.condition,
        attendance: nextAttendance,
        recentConditionNotices: [note, ...params.condition.recentConditionNotices].slice(0, 6),
      },
      managerTrustDelta: 0,
      managerRelationshipDelta: 0,
      warningIssued: false,
      notice: note,
    };
  }

  // Missing one optional session has little to no consequence
  if (params.reason === 'optional') {
    const nextMissedOpt = att.missedOptionalSessions + 1;
    const minorReminder = nextMissedOpt >= 3;
    const trustDelta = minorReminder ? -1 : 0;
    const relDelta = 0;
    const note = minorReminder
      ? 'Skipped several optional sessions — coaches noted you could push harder when rested.'
      : 'Skipped optional training session. No consequence from the manager.';
    const nextAttendance: CareerTrainingAttendanceState = {
      ...att,
      missedOptionalSessions: nextMissedOpt,
      lastManagerNote: note,
      lastSkippedDay: params.absoluteDay,
    };
    return {
      condition: {
        ...params.condition,
        attendance: nextAttendance,
        recentConditionNotices: [note, ...params.condition.recentConditionNotices].slice(0, 6),
      },
      managerTrustDelta: trustDelta,
      managerRelationshipDelta: relDelta,
      warningIssued: false,
      notice: note,
    };
  }

  // Unexplained absence from scheduled club training -> progressive realistic escalation
  const nextScheduled = att.scheduledSessionsTotal + 1;
  const nextUnexplained = att.unexplainedAbsences + 1;
  const nextConsecutiveAbs = att.consecutiveAbsences + 1;

  let nextWarning: 0 | 1 | 2 | 3 = att.warningLevel;
  let managerTrustDelta = 0;
  let managerRelationshipDelta = 0;
  let warningIssued = false;
  let note = '';

  if (nextUnexplained === 1 && nextConsecutiveAbs === 1) {
    nextWarning = 1;
    managerTrustDelta = -2;
    managerRelationshipDelta = -2;
    note =
      'Manager Concern: You missed a scheduled club training session without approval. Show up to the next session.';
  } else if (nextUnexplained === 2 || nextConsecutiveAbs === 2) {
    nextWarning = 2;
    managerTrustDelta = -5;
    managerRelationshipDelta = -5;
    warningIssued = true;
    note =
      'Manager Warning: Repeated unexplained training absences are hurting your standing and could cost you your starting place.';
  } else {
    nextWarning = 3;
    managerTrustDelta = -8;
    managerRelationshipDelta = -7;
    warningIssued = true;
    note =
      'Disciplinary Warning: Continued unexplained absences have damaged Manager Trust and put your matchday selection at risk!';
  }

  const nextAttendance: CareerTrainingAttendanceState = {
    ...att,
    scheduledSessionsTotal: nextScheduled,
    unexplainedAbsences: nextUnexplained,
    consecutiveAbsences: nextConsecutiveAbs,
    consecutiveAttended: 0,
    warningLevel: nextWarning,
    statusLabel: deriveAttendanceStatusLabel(nextWarning, att.attendedSessions, nextUnexplained),
    lastManagerNote: note,
    lastSkippedDay: params.absoluteDay,
  };

  return {
    condition: {
      ...params.condition,
      attendance: nextAttendance,
      recentConditionNotices: [note, ...params.condition.recentConditionNotices].slice(0, 6),
    },
    managerTrustDelta,
    managerRelationshipDelta,
    warningIssued,
    notice: note,
  };
}

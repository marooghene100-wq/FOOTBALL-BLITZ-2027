/**
 * FOOTBALL BLITZ 2027 — Realistic Injury, Fitness, Match Sharpness,
 * Rehabilitation, and Substitution Engine.
 *
 * Pure, deterministic, offline-safe logic shared by the live match engine,
 * Player Career training/calendar/selection systems, and UI panels.
 */

import type { PlayerRecord, PositionCode } from '../data/football/types';
import type { TrainingIntensity } from './playerCareerTraining';

// ============================================================================
// INJURY, SHARPNESS & REHABILITATION TYPES
// ============================================================================

export type CareerInjuryCategory =
  | 'minor_knock'
  | 'muscle_strain'
  | 'hamstring'
  | 'ankle'
  | 'knee'
  | 'bruising'
  | 'fatigue_strain';

export type CareerInjurySeverity = 'minor' | 'moderate' | 'major';

export type InjuryAvailabilityStatus =
  | 'fit'
  | 'minor_knock_playable'
  | 'rehabilitating'
  | 'unavailable'
  | 'returning_managed_minutes';

export type InjuryTriggerSource = 'match' | 'training' | 'workload';

export interface CareerInjuryRecord {
  id: string;
  category: CareerInjuryCategory;
  label: string;
  bodyPart: string;
  severity: CareerInjurySeverity;
  source: InjuryTriggerSource;
  sustainedDateLabel: string;
  sustainedAbsoluteDay: number;
  estimatedDaysTotal: number;
  recoveryDaysCompleted: number;
  recoveryProgressPct: number; // 0..100
  availabilityStatus: InjuryAvailabilityStatus;
  canPlayWithKnock: boolean;
  medicalNote: string;
  rehabSessionsCompleted: number;
  lastRehabDay: number | null;
  clearedDateLabel?: string | null;
  clearedAbsoluteDay?: number | null;
}

export interface CareerFitnessHistoryEntry {
  day: number;
  dateLabel: string;
  fitness: number;
  fatigue: number;
  matchSharpness: number;
  injured: boolean;
  injuryLabel?: string | null;
}

export type MedicalRehabActivityKind =
  | 'physiotherapy'
  | 'rehab_exercises'
  | 'recovery_session'
  | 'medical_assessment'
  | 'gradual_return_training';

export interface MedicalRehabActivityDefinition {
  id: MedicalRehabActivityKind;
  title: string;
  subtitle: string;
  recoveryDaysBonus: number; // fractional/integer healing acceleration
  fitnessGain: number;
  fatigueReduction: number;
  sharpnessGain: number;
  recoveryConditionGain: number;
  requiresMinRecoveryPct: number; // e.g., gradual return requires >= 60% healed
  allowedWhenHealthy: boolean;
}

export interface TrainingInjuryRestriction {
  canTrainPitch: boolean;
  allowedIntensities: TrainingIntensity[];
  reason: string;
  recommendedRehab: MedicalRehabActivityKind | null;
}

// ============================================================================
// SUBSTITUTION TYPES
// ============================================================================

export type SubstitutionReason =
  | 'injury'
  | 'fatigue'
  | 'poor_performance'
  | 'tactical'
  | 'managed_minutes'
  | 'protect_lead'
  | 'chase_goal';

export interface CompetitionSubstitutionRules {
  competitionLabel: string;
  maxSubs: number; // 3 or 5 typically
  maxWindows: number; // typically 3 (halftime does not consume a window)
  allowHalftimeFreeWindow: boolean;
}

export interface MatchSubstitutionEvent {
  id: string;
  team: 'blue' | 'red';
  minute: number;
  isHalftime: boolean;
  playerOutId: string;
  playerOutName: string;
  playerOutNumber: number;
  playerOutRole: string;
  playerInId: string;
  playerInName: string;
  playerInNumber: number;
  playerInRole: string;
  reason: SubstitutionReason;
  reasonLabel: string;
  involvesCareerUser: boolean;
  careerUserDirection?: 'subbed_off' | 'subbed_on';
}

export interface SubstitutionCandidatePlayer {
  id: string;
  name: string;
  number: number;
  role: string;
  primaryPosition: PositionCode;
  overall: number;
  stamina: number;
  staminaMax: number;
  liveMatchRating: number;
  isInjured: boolean;
  injurySeverity: CareerInjurySeverity | null;
  yellowCards: number;
  sentOff: boolean;
  isCareerUser: boolean;
  minutesOnPitch: number;
  subbedIn: boolean;
}

export interface BenchReplacementCandidate {
  record: PlayerRecord;
  alreadyUsed: boolean;
}

export interface TeamSubstitutionDecision {
  shouldSubstitute: boolean;
  playerOutId?: string;
  benchIndexIn?: number;
  reason?: SubstitutionReason;
  reasonLabel?: string;
}

export interface CareerUserBenchDecision {
  action: 'wait' | 'start_warmup' | 'sub_on' | 'unused_final';
  replacePlayerId?: string;
  reason?: SubstitutionReason;
  reasonLabel?: string;
  coachMessage?: string;
}

// ============================================================================
// INJURY CATALOG (ALL 7 CATEGORIES)
// ============================================================================

interface InjuryTemplate {
  category: CareerInjuryCategory;
  bodyPart: string;
  minor: { label: string; minDays: number; maxDays: number; note: string; playable: boolean };
  moderate: { label: string; minDays: number; maxDays: number; note: string };
  major: { label: string; minDays: number; maxDays: number; note: string };
}

export const INJURY_CATALOG: Record<CareerInjuryCategory, InjuryTemplate> = {
  minor_knock: {
    category: 'minor_knock',
    bodyPart: 'Lower Leg',
    minor: {
      label: 'Minor Shin Knock',
      minDays: 2,
      maxDays: 4,
      note: 'Impact knock from a challenge. Playable with discomfort, light recovery advised.',
      playable: true,
    },
    moderate: {
      label: 'Heavy Impact Knock',
      minDays: 6,
      maxDays: 9,
      note: 'Deep impact swelling around the calf. Rest and ice physiotherapy required.',
    },
    major: {
      label: 'Severe Bone Bruise',
      minDays: 14,
      maxDays: 21,
      note: 'Significant impact bruising requiring structured club rehab before full contact.',
    },
  },
  muscle_strain: {
    category: 'muscle_strain',
    bodyPart: 'Quadriceps',
    minor: {
      label: 'Grade 1 Quad Strain',
      minDays: 4,
      maxDays: 6,
      note: 'Mild muscle tightness. Manage load carefully and avoid maximal sprints.',
      playable: true,
    },
    moderate: {
      label: 'Grade 2 Muscle Strain',
      minDays: 10,
      maxDays: 16,
      note: 'Partial muscle fibre strain. Unavailable for selection until physio clearance.',
    },
    major: {
      label: 'Severe Thigh Muscle Tear',
      minDays: 24,
      maxDays: 38,
      note: 'Major muscle tear requiring phased rehabilitation and gradual return to match pace.',
    },
  },
  hamstring: {
    category: 'hamstring',
    bodyPart: 'Hamstring',
    minor: {
      label: 'Tight Hamstring',
      minDays: 4,
      maxDays: 7,
      note: 'Early hamstring tightness from repeat sprints. Controlled recovery needed.',
      playable: true,
    },
    moderate: {
      label: 'Hamstring Strain',
      minDays: 12,
      maxDays: 20,
      note: 'Classic sprinter hamstring strain. Full pitch training paused during rehab.',
    },
    major: {
      label: 'High-Grade Hamstring Tear',
      minDays: 28,
      maxDays: 45,
      note: 'Major hamstring injury. Requires comprehensive club physio and managed return minutes.',
    },
  },
  ankle: {
    category: 'ankle',
    bodyPart: 'Ankle',
    minor: {
      label: 'Rolled Ankle',
      minDays: 3,
      maxDays: 6,
      note: 'Mild ankle twist. Strapping and physiotherapy recommended.',
      playable: true,
    },
    moderate: {
      label: 'Ankle Ligament Sprain',
      minDays: 11,
      maxDays: 18,
      note: 'Lateral ankle sprain with swelling. Needs stability rehab before full contact.',
    },
    major: {
      label: 'High Ankle Sprain',
      minDays: 25,
      maxDays: 40,
      note: 'Significant syndesmosis ankle injury. Extended medical supervision required.',
    },
  },
  knee: {
    category: 'knee',
    bodyPart: 'Knee',
    minor: {
      label: 'Knee Joint Soreness',
      minDays: 4,
      maxDays: 7,
      note: 'Mild joint irritation after twisting movement. Light physio advised.',
      playable: true,
    },
    moderate: {
      label: 'MCL Knee Sprain',
      minDays: 14,
      maxDays: 24,
      note: 'Medial knee ligament strain. Out of matchday squads until stability is restored.',
    },
    major: {
      label: 'Major Knee Ligament Injury',
      minDays: 35,
      maxDays: 56,
      note: 'Serious knee injury requiring dedicated multi-week rehabilitation and gradual return.',
    },
  },
  bruising: {
    category: 'bruising',
    bodyPart: 'Hip / Rib',
    minor: {
      label: 'Surface Hip Bruising',
      minDays: 2,
      maxDays: 4,
      note: 'Tender bruising from physical duel. Safe to manage with recovery sessions.',
      playable: true,
    },
    moderate: {
      label: 'Deep Contusion Bruising',
      minDays: 7,
      maxDays: 12,
      note: 'Deep muscular bruising limiting sprint mechanics. Short recovery spell required.',
    },
    major: {
      label: 'Severe Rib / Hip Contusion',
      minDays: 15,
      maxDays: 22,
      note: 'Painful deep contusion restricting twisting and contact. Medical rest mandated.',
    },
  },
  fatigue_strain: {
    category: 'fatigue_strain',
    bodyPart: 'Calf / Groin',
    minor: {
      label: 'Workload Calf Tightness',
      minDays: 3,
      maxDays: 5,
      note: 'Accumulated fixture load caused calf tightness. Active recovery recommended.',
      playable: true,
    },
    moderate: {
      label: 'Overload Groin Strain',
      minDays: 10,
      maxDays: 16,
      note: 'Fatigue-induced adductor strain from congested fixtures without sufficient recovery.',
    },
    major: {
      label: 'Severe Overload Stress Strain',
      minDays: 22,
      maxDays: 34,
      note: 'High cumulative physical overload injury. Mandatory club rehabilitation programme.',
    },
  },
};

export const MEDICAL_REHAB_ACTIVITIES: MedicalRehabActivityDefinition[] = [
  {
    id: 'physiotherapy',
    title: 'Physiotherapy Session',
    subtitle: 'Targeted tissue release, massage & mobility with the club head physio.',
    recoveryDaysBonus: 1.5,
    fitnessGain: 4,
    fatigueReduction: 8,
    sharpnessGain: 0,
    recoveryConditionGain: 9,
    requiresMinRecoveryPct: 0,
    allowedWhenHealthy: true,
  },
  {
    id: 'rehab_exercises',
    title: 'Guided Rehab Exercises',
    subtitle: 'Controlled strength and stability work in the medical gym.',
    recoveryDaysBonus: 1.8,
    fitnessGain: 6,
    fatigueReduction: 3,
    sharpnessGain: 2,
    recoveryConditionGain: 5,
    requiresMinRecoveryPct: 15,
    allowedWhenHealthy: false,
  },
  {
    id: 'recovery_session',
    title: 'Hydro & Cryo Recovery',
    subtitle: 'Low-impact hydrotherapy pool and cold-water recovery to clear soreness.',
    recoveryDaysBonus: 1.1,
    fitnessGain: 3,
    fatigueReduction: 14,
    sharpnessGain: 0,
    recoveryConditionGain: 12,
    requiresMinRecoveryPct: 0,
    allowedWhenHealthy: true,
  },
  {
    id: 'medical_assessment',
    title: 'Medical Assessment & Scan',
    subtitle: 'Detailed biomechanical check to refine your recovery plan and clearance date.',
    recoveryDaysBonus: 1.0,
    fitnessGain: 2,
    fatigueReduction: 4,
    sharpnessGain: 1,
    recoveryConditionGain: 6,
    requiresMinRecoveryPct: 0,
    allowedWhenHealthy: true,
  },
  {
    id: 'gradual_return_training',
    title: 'Gradual Return-to-Training',
    subtitle: 'Non-contact ball work & progressive jogging to rebuild match sharpness safely.',
    recoveryDaysBonus: 1.6,
    fitnessGain: 8,
    fatigueReduction: -3,
    sharpnessGain: 10,
    recoveryConditionGain: 3,
    requiresMinRecoveryPct: 55,
    allowedWhenHealthy: false,
  },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// ============================================================================
// INJURY PROBABILITY & CREATION (BALANCED — NEVER AUTOMATIC FROM LOW FITNESS)
// ============================================================================

export interface InjuryRiskInput {
  source: InjuryTriggerSource;
  fitness: number; // 0..100
  fatigue: number; // 0..100
  matchStamina?: number; // 0..100 (for in-match events)
  consecutiveMatchesPlayed: number;
  eventImpactStrength?: number; // 0..1 (e.g. heavy tackle = 0.85, sprint burst = 0.35)
  trainingIntensity?: TrainingIntensity;
  alreadyHasMinorKnock?: boolean;
  matchSharpness?: number; // 0..100
}

/**
 * Computes a realistic, balanced per-event injury probability.
 * Design guarantees:
 * - Low fitness increases risk moderately but NEVER guarantees injury (capped well below 1.0).
 * - Fresh players taking normal challenges have very low injury probability.
 * - Heavy tackles, accumulated fatigue, congested consecutive matches, or playing through a minor knock raise risk realistically.
 */
export function computeRealisticInjuryProbability(input: InjuryRiskInput): number {
  const fitness = clamp(input.fitness, 0, 100);
  const fatigue = clamp(input.fatigue, 0, 100);
  const stamina = clamp(input.matchStamina ?? 80, 0, 100);
  const consecutive = Math.max(0, input.consecutiveMatchesPlayed);
  const impact = clamp(input.eventImpactStrength ?? 0.4, 0, 1);
  const sharpness = clamp(input.matchSharpness ?? 75, 0, 100);

  let baseProb = 0.004;
  if (input.source === 'match') {
    // Evaluated on heavy physical challenges or periodic high-fatigue checks (NOT per frame)
    baseProb = 0.0055 + impact * 0.014;
  } else if (input.source === 'training') {
    const intensityBase =
      input.trainingIntensity === 'high'
        ? 0.022
        : input.trainingIntensity === 'medium'
          ? 0.009
          : 0.0025;
    baseProb = intensityBase;
  } else {
    baseProb = 0.006;
  }

  // Workload & fatigue modifiers (gradual, never automatic)
  let riskMult = 1.0;
  if (fatigue >= 78) riskMult += 0.95;
  else if (fatigue >= 60) riskMult += 0.48;
  else if (fatigue >= 42) riskMult += 0.18;

  if (fitness < 55) riskMult += 0.45;
  else if (fitness < 72) riskMult += 0.2;

  if (input.source === 'match') {
    if (stamina < 22) riskMult += 0.72;
    else if (stamina < 40) riskMult += 0.32;
  }

  if (consecutive >= 5) riskMult += 0.42;
  else if (consecutive >= 3) riskMult += 0.2;

  if (sharpness < 45) riskMult += 0.15;
  if (input.alreadyHasMinorKnock) riskMult += 0.65;

  const finalProb = baseProb * riskMult;
  // Hard cap ensures injuries are NEVER guaranteed on any single event
  const cap = input.source === 'training' ? 0.14 : 0.12;
  return clamp(Math.round(finalProb * 10000) / 10000, 0.001, cap);
}

/**
 * Generates a realistic typed CareerInjuryRecord given context and deterministic random source.
 */
export function generateRealisticInjury(params: {
  source: InjuryTriggerSource;
  causeHint?: 'tackle' | 'sprint' | 'workload' | 'training_overload';
  fitness: number;
  fatigue: number;
  consecutiveMatchesPlayed: number;
  dateLabel: string;
  absoluteDay: number;
  alreadyHasMinorKnock?: boolean;
  randomFn?: () => number;
  forcedCategory?: CareerInjuryCategory;
  forcedSeverity?: CareerInjurySeverity;
}): CareerInjuryRecord {
  const rand = params.randomFn ?? Math.random;
  const rCat = rand();
  const rSev = rand();
  const rDur = rand();

  let category: CareerInjuryCategory;
  if (params.forcedCategory) {
    category = params.forcedCategory;
  } else if (params.causeHint === 'tackle') {
    if (rCat < 0.32) category = 'minor_knock';
    else if (rCat < 0.56) category = 'ankle';
    else if (rCat < 0.76) category = 'bruising';
    else if (rCat < 0.9) category = 'knee';
    else category = 'muscle_strain';
  } else if (params.causeHint === 'sprint') {
    if (rCat < 0.45) category = 'hamstring';
    else if (rCat < 0.78) category = 'muscle_strain';
    else category = 'fatigue_strain';
  } else if (params.causeHint === 'workload' || params.fatigue >= 68) {
    if (rCat < 0.42) category = 'fatigue_strain';
    else if (rCat < 0.72) category = 'hamstring';
    else if (rCat < 0.9) category = 'muscle_strain';
    else category = 'minor_knock';
  } else {
    const allCats: CareerInjuryCategory[] = [
      'minor_knock',
      'muscle_strain',
      'hamstring',
      'ankle',
      'knee',
      'bruising',
      'fatigue_strain',
    ];
    category = allCats[Math.min(allCats.length - 1, Math.floor(rCat * allCats.length))];
  }

  let severity: CareerInjurySeverity;
  if (params.forcedSeverity) {
    severity = params.forcedSeverity;
  } else {
    // Mostly minor (58%), moderate (31%), major (11%); elevated slightly if already carrying a knock or high fatigue
    const majorThreshold = params.alreadyHasMinorKnock || params.fatigue >= 80 ? 0.84 : 0.9;
    const modThreshold = params.alreadyHasMinorKnock || params.fatigue >= 72 ? 0.48 : 0.58;
    if (rSev >= majorThreshold) severity = 'major';
    else if (rSev >= modThreshold) severity = 'moderate';
    else severity = 'minor';
  }

  const tpl = INJURY_CATALOG[category];
  const spec =
    severity === 'minor'
      ? tpl.minor
      : severity === 'moderate'
        ? tpl.moderate
        : tpl.major;

  const estimatedDaysTotal =
    spec.minDays + Math.round((spec.maxDays - spec.minDays) * clamp(rDur, 0, 1));
  const canPlayWithKnock = severity === 'minor' && tpl.minor.playable;
  const availabilityStatus: InjuryAvailabilityStatus = canPlayWithKnock
    ? 'minor_knock_playable'
    : 'unavailable';

  return {
    id: `inj-${params.absoluteDay}-${category}-${Math.floor(rand() * 100000)}`,
    category,
    label: spec.label,
    bodyPart: tpl.bodyPart,
    severity,
    source: params.source,
    sustainedDateLabel: params.dateLabel,
    sustainedAbsoluteDay: params.absoluteDay,
    estimatedDaysTotal,
    recoveryDaysCompleted: 0,
    recoveryProgressPct: 0,
    availabilityStatus,
    canPlayWithKnock,
    medicalNote: spec.note,
    rehabSessionsCompleted: 0,
    lastRehabDay: null,
    clearedDateLabel: null,
    clearedAbsoluteDay: null,
  };
}

export function rollForInjuryEvent(params: InjuryRiskInput & {
  causeHint?: 'tackle' | 'sprint' | 'workload' | 'training_overload';
  dateLabel: string;
  absoluteDay: number;
  randomFn?: () => number;
}): CareerInjuryRecord | null {
  const rand = params.randomFn ?? Math.random;
  const prob = computeRealisticInjuryProbability(params);
  if (rand() >= prob) return null;
  return generateRealisticInjury({
    source: params.source,
    causeHint: params.causeHint,
    fitness: params.fitness,
    fatigue: params.fatigue,
    consecutiveMatchesPlayed: params.consecutiveMatchesPlayed,
    dateLabel: params.dateLabel,
    absoluteDay: params.absoluteDay,
    alreadyHasMinorKnock: params.alreadyHasMinorKnock,
    randomFn: rand,
  });
}

// ============================================================================
// MATCH SHARPNESS & REHABILITATION PROGRESSION
// ============================================================================

export function computeMatchSharpnessUpdateFromMatch(params: {
  currentSharpness: number;
  minutesPlayed: number;
  matchRating: number;
}): number {
  const base = clamp(params.currentSharpness, 20, 100);
  if (params.minutesPlayed <= 0) {
    // Unused on bench slightly drops sharpness
    return clamp(Math.round(base - 2), 25, 100);
  }
  const minuteGain = params.minutesPlayed >= 65 ? 9 : params.minutesPlayed >= 30 ? 6 : 3;
  const ratingBonus = params.matchRating >= 7.4 ? 3 : params.matchRating >= 6.5 ? 1 : 0;
  return clamp(Math.round(base + minuteGain + ratingBonus), 25, 100);
}

export function computeMatchSharpnessUpdateFromTraining(params: {
  currentSharpness: number;
  intensity: TrainingIntensity;
  qualityScore: number;
}): number {
  const base = clamp(params.currentSharpness, 20, 100);
  const intensityGain =
    params.intensity === 'high' ? 6 : params.intensity === 'medium' ? 4 : 2;
  const qualityBonus = params.qualityScore >= 78 ? 2 : 0;
  return clamp(Math.round(base + intensityGain + qualityBonus), 25, 100);
}

export function computeDailySharpnessDecay(params: {
  currentSharpness: number;
  isInjuredUnavailable: boolean;
  trainedToday: boolean;
  playedMatchToday: boolean;
}): number {
  const base = clamp(params.currentSharpness, 20, 100);
  if (params.trainedToday || params.playedMatchToday) return base;
  const decay = params.isInjuredUnavailable ? 3 : 1;
  return clamp(Math.round(base - decay), 25, 100);
}

export function getTrainingRestrictionForInjury(
  activeInjury: CareerInjuryRecord | null | undefined
): TrainingInjuryRestriction {
  if (!activeInjury) {
    return {
      canTrainPitch: true,
      allowedIntensities: ['light', 'medium', 'high'],
      reason: 'Fully cleared for all training intensities.',
      recommendedRehab: null,
    };
  }
  if (activeInjury.availabilityStatus === 'minor_knock_playable') {
    return {
      canTrainPitch: true,
      allowedIntensities: ['light', 'medium'],
      reason: `${activeInjury.label}: Intense drills restricted until cleared. Light/Medium drills or Club Physio advised.`,
      recommendedRehab: 'physiotherapy',
    };
  }
  if (activeInjury.recoveryProgressPct >= 65) {
    return {
      canTrainPitch: false,
      allowedIntensities: [],
      reason: `${activeInjury.label} (${activeInjury.recoveryProgressPct}% healed): Full pitch sessions locked. Complete Gradual Return-to-Training in the Medical Centre.`,
      recommendedRehab: 'gradual_return_training',
    };
  }
  return {
    canTrainPitch: false,
    allowedIntensities: [],
    reason: `${activeInjury.label} (${activeInjury.severity}): Unavailable for pitch training. Focus on Club Medical Centre rehabilitation.`,
    recommendedRehab: activeInjury.recoveryProgressPct >= 20 ? 'rehab_exercises' : 'physiotherapy',
  };
}

export function advanceActiveInjuryOneDay(params: {
  activeInjury: CareerInjuryRecord;
  recoveryCondition: number;
  currentDateLabel: string;
  currentAbsoluteDay: number;
}): {
  activeInjury: CareerInjuryRecord | null;
  clearedRecord: CareerInjuryRecord | null;
  dayProgressed: number;
  wasUnavailableDay: boolean;
  recommendedManagedMatches: number;
} {
  const inj = params.activeInjury;
  const wasUnavailableDay = !inj.canPlayWithKnock;
  // Good sleep/recovery condition helps daily healing slightly
  const dailyRate = params.recoveryCondition >= 82 ? 1.12 : params.recoveryCondition < 55 ? 0.85 : 1.0;
  const nextDaysCompleted = Math.min(
    inj.estimatedDaysTotal,
    Math.round((inj.recoveryDaysCompleted + dailyRate) * 10) / 10
  );
  const pct = clamp(Math.round((nextDaysCompleted / Math.max(1, inj.estimatedDaysTotal)) * 100), 0, 100);

  if (nextDaysCompleted >= inj.estimatedDaysTotal || pct >= 100) {
    const clearedRecord: CareerInjuryRecord = {
      ...inj,
      recoveryDaysCompleted: inj.estimatedDaysTotal,
      recoveryProgressPct: 100,
      availabilityStatus: 'fit',
      clearedDateLabel: params.currentDateLabel,
      clearedAbsoluteDay: params.currentAbsoluteDay,
    };
    const recommendedManagedMatches =
      inj.severity === 'major' ? 3 : inj.severity === 'moderate' ? 2 : 0;
    return {
      activeInjury: null,
      clearedRecord,
      dayProgressed: dailyRate,
      wasUnavailableDay,
      recommendedManagedMatches,
    };
  }

  const nextAvailability: InjuryAvailabilityStatus = inj.canPlayWithKnock
    ? 'minor_knock_playable'
    : pct >= 35
      ? 'rehabilitating'
      : 'unavailable';

  return {
    activeInjury: {
      ...inj,
      recoveryDaysCompleted: nextDaysCompleted,
      recoveryProgressPct: pct,
      availabilityStatus: nextAvailability,
    },
    clearedRecord: null,
    dayProgressed: dailyRate,
    wasUnavailableDay,
    recommendedManagedMatches: 0,
  };
}

export function applyMedicalRehabActivity(params: {
  activityKind: MedicalRehabActivityKind;
  activeInjury: CareerInjuryRecord | null;
  fitness: number;
  fatigue: number;
  matchSharpness: number;
  recoveryCondition: number;
  currentDateLabel: string;
  currentAbsoluteDay: number;
}): {
  performed: boolean;
  reason?: string;
  activeInjury: CareerInjuryRecord | null;
  clearedRecord: CareerInjuryRecord | null;
  fitness: number;
  fatigue: number;
  matchSharpness: number;
  recoveryCondition: number;
  recommendedManagedMatches: number;
  summary: string;
} {
  const def = MEDICAL_REHAB_ACTIVITIES.find((a) => a.id === params.activityKind);
  if (!def) {
    return {
      performed: false,
      reason: 'Unknown medical rehabilitation activity.',
      activeInjury: params.activeInjury,
      clearedRecord: null,
      fitness: params.fitness,
      fatigue: params.fatigue,
      matchSharpness: params.matchSharpness,
      recoveryCondition: params.recoveryCondition,
      recommendedManagedMatches: 0,
      summary: 'Invalid rehabilitation option.',
    };
  }

  if (!params.activeInjury) {
    if (!def.allowedWhenHealthy) {
      return {
        performed: false,
        reason: `${def.title} is only available during active injury rehabilitation.`,
        activeInjury: null,
        clearedRecord: null,
        fitness: params.fitness,
        fatigue: params.fatigue,
        matchSharpness: params.matchSharpness,
        recoveryCondition: params.recoveryCondition,
        recommendedManagedMatches: 0,
        summary: `${def.title} requires an active injury.`,
      };
    }
    const nextFitness = clamp(params.fitness + def.fitnessGain, 20, 100);
    const nextFatigue = clamp(params.fatigue - def.fatigueReduction, 0, 100);
    const nextSharpness = clamp(params.matchSharpness + def.sharpnessGain, 20, 100);
    const nextRecovery = clamp(params.recoveryCondition + def.recoveryConditionGain, 25, 100);
    return {
      performed: true,
      activeInjury: null,
      clearedRecord: null,
      fitness: nextFitness,
      fatigue: nextFatigue,
      matchSharpness: nextSharpness,
      recoveryCondition: nextRecovery,
      recommendedManagedMatches: 0,
      summary: `${def.title} completed at Club Medical Centre: Fatigue -${Math.max(0, params.fatigue - nextFatigue)}, Fitness +${Math.max(0, nextFitness - params.fitness)}.`,
    };
  }

  if (params.activeInjury.lastRehabDay === params.currentAbsoluteDay) {
    return {
      performed: false,
      reason: 'You have already completed a medical rehabilitation session today. Rest and return tomorrow.',
      activeInjury: params.activeInjury,
      clearedRecord: null,
      fitness: params.fitness,
      fatigue: params.fatigue,
      matchSharpness: params.matchSharpness,
      recoveryCondition: params.recoveryCondition,
      recommendedManagedMatches: 0,
      summary: 'Already completed rehab today.',
    };
  }

  if (params.activeInjury.recoveryProgressPct < def.requiresMinRecoveryPct) {
    return {
      performed: false,
      reason: `${def.title} unlocks at ${def.requiresMinRecoveryPct}% recovery progress (currently ${params.activeInjury.recoveryProgressPct}%).`,
      activeInjury: params.activeInjury,
      clearedRecord: null,
      fitness: params.fitness,
      fatigue: params.fatigue,
      matchSharpness: params.matchSharpness,
      recoveryCondition: params.recoveryCondition,
      recommendedManagedMatches: 0,
      summary: 'Too early for this rehab phase.',
    };
  }

  const nextDaysCompleted = Math.min(
    params.activeInjury.estimatedDaysTotal,
    Math.round((params.activeInjury.recoveryDaysCompleted + def.recoveryDaysBonus) * 10) / 10
  );
  const pct = clamp(
    Math.round((nextDaysCompleted / Math.max(1, params.activeInjury.estimatedDaysTotal)) * 100),
    0,
    100
  );

  const nextFitness = clamp(params.fitness + def.fitnessGain, 20, 100);
  const nextFatigue = clamp(params.fatigue - def.fatigueReduction, 0, 100);
  const nextSharpness = clamp(params.matchSharpness + def.sharpnessGain, 20, 100);
  const nextRecovery = clamp(params.recoveryCondition + def.recoveryConditionGain, 25, 100);

  if (nextDaysCompleted >= params.activeInjury.estimatedDaysTotal || pct >= 100) {
    const clearedRecord: CareerInjuryRecord = {
      ...params.activeInjury,
      recoveryDaysCompleted: params.activeInjury.estimatedDaysTotal,
      recoveryProgressPct: 100,
      availabilityStatus: 'fit',
      rehabSessionsCompleted: params.activeInjury.rehabSessionsCompleted + 1,
      lastRehabDay: params.currentAbsoluteDay,
      clearedDateLabel: params.currentDateLabel,
      clearedAbsoluteDay: params.currentAbsoluteDay,
    };
    const managed =
      params.activeInjury.severity === 'major'
        ? 3
        : params.activeInjury.severity === 'moderate'
          ? 2
          : 0;
    return {
      performed: true,
      activeInjury: null,
      clearedRecord,
      fitness: nextFitness,
      fatigue: nextFatigue,
      matchSharpness: nextSharpness,
      recoveryCondition: nextRecovery,
      recommendedManagedMatches: managed,
      summary: `${def.title} complete — Medical Staff cleared you to return from ${params.activeInjury.label}!`,
    };
  }

  const updatedInjury: CareerInjuryRecord = {
    ...params.activeInjury,
    recoveryDaysCompleted: nextDaysCompleted,
    recoveryProgressPct: pct,
    availabilityStatus: params.activeInjury.canPlayWithKnock
      ? 'minor_knock_playable'
      : 'rehabilitating',
    rehabSessionsCompleted: params.activeInjury.rehabSessionsCompleted + 1,
    lastRehabDay: params.currentAbsoluteDay,
  };

  return {
    performed: true,
    activeInjury: updatedInjury,
    clearedRecord: null,
    fitness: nextFitness,
    fatigue: nextFatigue,
    matchSharpness: nextSharpness,
    recoveryCondition: nextRecovery,
    recommendedManagedMatches: 0,
    summary: `${def.title} completed: ${updatedInjury.label} recovery now at ${pct}% (${Math.max(1, Math.ceil(updatedInjury.estimatedDaysTotal - updatedInjury.recoveryDaysCompleted))}d remaining).`,
  };
}

export function getOverallAvailabilityStatus(params: {
  activeInjury: CareerInjuryRecord | null | undefined;
  returnToPlayManagedMatches: number;
}): InjuryAvailabilityStatus {
  if (params.activeInjury) {
    return params.activeInjury.availabilityStatus;
  }
  if (params.returnToPlayManagedMatches > 0) {
    return 'returning_managed_minutes';
  }
  return 'fit';
}

// ============================================================================
// COMPETITION SUBSTITUTION RULES & POSITION COMPATIBILITY
// ============================================================================

export function getCompetitionSubstitutionRules(params?: {
  competitionId?: string | null;
  competitionName?: string | null;
  isInternational?: boolean;
  isFriendly?: boolean;
}): CompetitionSubstitutionRules {
  const id = (params?.competitionId ?? '').toLowerCase();
  const name = (params?.competitionName ?? '').toLowerCase();
  if (params?.isFriendly || id.includes('friendly') || name.includes('friendly')) {
    return {
      competitionLabel: params?.competitionName || 'Club Friendly',
      maxSubs: 5,
      maxWindows: 3,
      allowHalftimeFreeWindow: true,
    };
  }
  if (params?.isInternational || id.includes('world') || id.includes('euro') || id.includes('copa')) {
    return {
      competitionLabel: params?.competitionName || 'International Match',
      maxSubs: 5,
      maxWindows: 3,
      allowHalftimeFreeWindow: true,
    };
  }
  if (id.includes('cup') || name.includes('cup')) {
    return {
      competitionLabel: params?.competitionName || 'Domestic Cup',
      maxSubs: 5,
      maxWindows: 3,
      allowHalftimeFreeWindow: true,
    };
  }
  return {
    competitionLabel: params?.competitionName || 'League Competition',
    maxSubs: 5,
    maxWindows: 3,
    allowHalftimeFreeWindow: true,
  };
}

export function getPositionLineGroup(pos: string): 'GK' | 'DEF' | 'MID' | 'ATT' {
  const p = pos.toUpperCase();
  if (p === 'GK') return 'GK';
  if (p === 'CB' || p === 'LB' || p === 'RB' || p === 'LWB' || p === 'RWB' || p === 'DEF') return 'DEF';
  if (p === 'CDM' || p === 'CM' || p === 'CAM' || p === 'LM' || p === 'RM' || p === 'MID') return 'MID';
  return 'ATT';
}

function scoreBenchMatchForSlot(
  benchPlayer: PlayerRecord,
  targetRole: string,
  targetPrimaryPos: PositionCode,
  tacticalBias: 'neutral' | 'attack' | 'defend'
): number {
  const targetGroup = getPositionLineGroup(targetPrimaryPos || targetRole);
  const benchGroup = getPositionLineGroup(benchPlayer.primaryPosition);

  // Never put an outfielder in GK or GK outfield unless emergency
  if (targetGroup === 'GK' && benchGroup !== 'GK') return -1000;
  if (targetGroup !== 'GK' && benchGroup === 'GK') return -1000;

  let score = benchPlayer.overall * 0.65;
  if (benchPlayer.primaryPosition === targetPrimaryPos) score += 35;
  else if (benchPlayer.secondaryPositions?.includes(targetPrimaryPos)) score += 24;
  else if (benchGroup === targetGroup) score += 16;
  else if (
    (targetGroup === 'MID' && (benchGroup === 'ATT' || benchGroup === 'DEF')) ||
    (targetGroup === 'ATT' && benchGroup === 'MID') ||
    (targetGroup === 'DEF' && benchGroup === 'MID')
  ) {
    score += 4;
  } else {
    score -= 22;
  }

  if (tacticalBias === 'attack' && benchGroup === 'ATT') score += 12;
  if (tacticalBias === 'defend' && (benchGroup === 'DEF' || benchPlayer.primaryPosition === 'CDM')) {
    score += 12;
  }
  return score;
}

export function getSubstitutionReasonLabel(reason: SubstitutionReason): string {
  switch (reason) {
    case 'injury':
      return 'Injury';
    case 'fatigue':
      return 'Fatigue / Stamina';
    case 'poor_performance':
      return 'Performance Change';
    case 'managed_minutes':
      return 'Managed Return Minutes';
    case 'protect_lead':
      return 'Defensive Reinforcement';
    case 'chase_goal':
      return 'Attacking Spark';
    case 'tactical':
    default:
      return 'Tactical Change';
  }
}

// ============================================================================
// TACTICAL AI SUBSTITUTION EVALUATION (BOTH TEAMS + PLAYER CAREER USER)
// ============================================================================

export function evaluateTeamSubstitutionDecision(params: {
  team: 'blue' | 'red';
  matchMinute: number;
  isHalftime: boolean;
  goalDiff: number; // teamScore - opponentScore
  onPitchPlayers: SubstitutionCandidatePlayer[];
  bench: BenchReplacementCandidate[];
  subsUsed: number;
  windowsUsed: number;
  rules: CompetitionSubstitutionRules;
  lastSubMinuteForTeam: number;
  careerUserManagedMinutesCap?: number | null; // e.g., 60 when returning from injury
  allowSubbingCareerUser?: boolean;
  careerUserManagerTrust?: number; // 0..100 — higher trust reduces unnecessary early hooks
  careerUserManagerRelationship?: number; // 0..100 — stronger personal bond builds patience
}): TeamSubstitutionDecision {
  const {
    matchMinute,
    isHalftime,
    goalDiff,
    onPitchPlayers,
    bench,
    subsUsed,
    windowsUsed,
    rules,
    lastSubMinuteForTeam,
    careerUserManagedMinutesCap,
    allowSubbingCareerUser = true,
    careerUserManagerTrust = 55,
    careerUserManagerRelationship = 55,
  } = params;

  if (subsUsed >= rules.maxSubs) return { shouldSubstitute: false };
  const availableBench = bench
    .map((b, idx) => ({ ...b, idx }))
    .filter((b) => !b.alreadyUsed);
  if (availableBench.length === 0) return { shouldSubstitute: false };

  const consumesWindow = !(isHalftime && rules.allowHalftimeFreeWindow);
  if (consumesWindow && windowsUsed >= rules.maxWindows) {
    return { shouldSubstitute: false };
  }

  // 1. PRIORITY: Forced injury substitution (moderate/major injury)
  const injuredPlayer = onPitchPlayers.find(
    (p) =>
      !p.sentOff &&
      p.isInjured &&
      (p.injurySeverity === 'moderate' || p.injurySeverity === 'major')
  );
  if (injuredPlayer) {
    let bestIdx = -1;
    let bestScore = -Infinity;
    for (const cand of availableBench) {
      const s = scoreBenchMatchForSlot(
        cand.record,
        injuredPlayer.role,
        injuredPlayer.primaryPosition,
        'neutral'
      );
      if (s > bestScore) {
        bestScore = s;
        bestIdx = cand.idx;
      }
    }
    if (bestIdx >= 0 && bestScore > -500) {
      return {
        shouldSubstitute: true,
        playerOutId: injuredPlayer.id,
        benchIndexIn: bestIdx,
        reason: 'injury',
        reasonLabel: getSubstitutionReasonLabel('injury'),
      };
    }
  }

  // Stagger non-injury substitutions naturally (never all at once!)
  const minCooldownMinutes = isHalftime ? 0 : 7;
  if (!isHalftime && matchMinute < 52) return { shouldSubstitute: false };
  if (!isHalftime && lastSubMinuteForTeam > 0 && matchMinute - lastSubMinuteForTeam < minCooldownMinutes) {
    return { shouldSubstitute: false };
  }
  // Keep substitutions realistic across match windows (target ~2-4 subs over 55'-87')
  if (!isHalftime && matchMinute > 88) return { shouldSubstitute: false };

  const tacticalBias: 'neutral' | 'attack' | 'defend' =
    goalDiff < 0 && matchMinute >= 58
      ? 'attack'
      : goalDiff > 0 && matchMinute >= 72
        ? 'defend'
        : 'neutral';

  // Evaluate every eligible outfield player (and GK only if injured, handled above)
  let bestOut: SubstitutionCandidatePlayer | null = null;
  let bestOutUrgency = 0;
  let bestOutReason: SubstitutionReason = 'tactical';

  for (const p of onPitchPlayers) {
    if (p.sentOff || p.role === 'GK') continue;
    if (p.subbedIn && p.minutesOnPitch < 22) continue;
    if (p.isCareerUser && !allowSubbingCareerUser) continue;

    let urgency = 0;
    let reason: SubstitutionReason = 'tactical';

    // Managed return-to-play minutes cap for career user returning from injury
    if (
      p.isCareerUser &&
      careerUserManagedMinutesCap != null &&
      p.minutesOnPitch >= careerUserManagedMinutesCap
    ) {
      urgency = 92;
      reason = 'managed_minutes';
    } else {
      // Fatigue / Stamina urgency
      if (p.stamina <= 24) {
        urgency = Math.max(urgency, 82 + (24 - p.stamina));
        reason = 'fatigue';
      } else if (p.stamina <= 38 && matchMinute >= 58) {
        urgency = Math.max(urgency, 56 + (38 - p.stamina));
        reason = 'fatigue';
      } else if (p.stamina <= 48 && matchMinute >= 70) {
        urgency = Math.max(urgency, 46 + (48 - p.stamina));
        reason = 'fatigue';
      }

      // Poor match performance urgency (applies even to 86+ OVR players!)
      if (p.liveMatchRating <= 5.2 && matchMinute >= 55) {
        const perfUrg = 76 + (5.5 - p.liveMatchRating) * 18;
        if (perfUrg > urgency) {
          urgency = perfUrg;
          reason = 'poor_performance';
        }
      } else if (p.liveMatchRating <= 5.7 && matchMinute >= 64) {
        const perfUrg = 58 + (5.8 - p.liveMatchRating) * 14;
        if (perfUrg > urgency) {
          urgency = perfUrg;
          reason = 'poor_performance';
        }
      }

      // Minor knock precaution late in match
      if (p.isInjured && p.injurySeverity === 'minor' && matchMinute >= 55) {
        if (68 > urgency) {
          urgency = 68;
          reason = 'injury';
        }
      }

      // Tactical scoreline shift
      const group = getPositionLineGroup(p.primaryPosition || p.role);
      if (tacticalBias === 'attack' && matchMinute >= 62 && (group === 'MID' || group === 'ATT') && p.stamina < 62) {
        const tacUrg = 52 + (62 - p.stamina) * 0.5;
        if (tacUrg > urgency) {
          urgency = tacUrg;
          reason = 'chase_goal';
        }
      } else if (tacticalBias === 'defend' && matchMinute >= 74 && group === 'ATT' && p.stamina < 64) {
        const tacUrg = 50 + (64 - p.stamina) * 0.5;
        if (tacUrg > urgency) {
          urgency = tacUrg;
          reason = 'protect_lead';
        }
      }

      // Halftime change only for very poor performance (< 5.3) or very tired (< 45)
      if (isHalftime) {
        if (p.liveMatchRating <= 5.3) {
          urgency = Math.max(urgency, 72);
          reason = 'poor_performance';
        } else if (p.stamina < 45) {
          urgency = Math.max(urgency, 64);
          reason = 'fatigue';
        } else {
          urgency = 0;
        }
      }
    }

    // Yellow card risk bonus if already borderline
    if (p.yellowCards > 0 && urgency >= 42) urgency += 8;

    // Manager trust & personal relationship shield the career user from unnecessary early hooks,
    // while ALWAYS respecting genuine injuries, managed return caps, severe exhaustion, or very poor form.
    if (
      p.isCareerUser &&
      reason !== 'injury' &&
      reason !== 'managed_minutes' &&
      p.stamina > 18 &&
      p.liveMatchRating > 5.0
    ) {
      const trustBond =
        clamp(careerUserManagerTrust, 0, 100) * 0.65 +
        clamp(careerUserManagerRelationship, 0, 100) * 0.35;
      if (trustBond >= 62) {
        // Strong manager trust keeps the player on longer unless truly exhausted or struggling badly
        const protection = Math.min(22, Math.round((trustBond - 55) * 0.48));
        urgency = Math.max(0, urgency - protection);
      } else if (trustBond < 40) {
        // Low trust makes the manager noticeably quicker to substitute the player
        const scrutiny = Math.min(12, Math.round((42 - trustBond) * 0.32));
        urgency += scrutiny;
      }
    }

    if (urgency > bestOutUrgency) {
      bestOutUrgency = urgency;
      bestOut = p;
      bestOutReason = reason;
    }
  }

  // Require meaningful urgency threshold so managers don't make random nonsense subs
  const threshold = matchMinute >= 74 ? 46 : matchMinute >= 64 ? 52 : 60;
  if (!bestOut || bestOutUrgency < threshold) {
    return { shouldSubstitute: false };
  }

  let bestBenchIdx = -1;
  let bestBenchScore = -Infinity;
  for (const cand of availableBench) {
    const score = scoreBenchMatchForSlot(
      cand.record,
      bestOut.role,
      bestOut.primaryPosition,
      tacticalBias
    );
    if (score > bestBenchScore) {
      bestBenchScore = score;
      bestBenchIdx = cand.idx;
    }
  }

  if (bestBenchIdx < 0 || bestBenchScore < -50) {
    return { shouldSubstitute: false };
  }

  return {
    shouldSubstitute: true,
    playerOutId: bestOut.id,
    benchIndexIn: bestBenchIdx,
    reason: bestOutReason,
    reasonLabel: getSubstitutionReasonLabel(bestOutReason),
  };
}

/**
 * Evaluates whether the manager calls the Player Career user to warm up and enter
 * from the bench during a live match.
 * Intentionally NOT guaranteed every match: depends on scoreline, teammate fatigue/rating,
 * user's fitness, manager trust, and remaining substitutions.
 */
export function evaluateCareerUserBenchDecision(params: {
  matchMinute: number;
  goalDiff: number;
  userPosition: PositionCode;
  userOverall: number;
  userFitness: number;
  userFatigue: number;
  managerTrust: number;
  managerRelationship?: number;
  currentlyWarmingUp: boolean;
  warmupStartedMinute: number | null;
  subsUsed: number;
  windowsUsed: number;
  rules: CompetitionSubstitutionRules;
  blueOnPitch: SubstitutionCandidatePlayer[];
  isManagedReturn: boolean;
  randomRoll?: number; // 0..1 deterministic roll for variety
}): CareerUserBenchDecision {
  const {
    matchMinute,
    goalDiff,
    userPosition,
    userOverall,
    userFitness,
    userFatigue,
    managerTrust,
    managerRelationship = managerTrust,
    currentlyWarmingUp,
    warmupStartedMinute,
    subsUsed,
    windowsUsed,
    rules,
    blueOnPitch,
    isManagedReturn,
    randomRoll = 0.45,
  } = params;

  if (subsUsed >= rules.maxSubs || windowsUsed >= rules.maxWindows) {
    return { action: 'unused_final' };
  }
  if (matchMinute >= 87 && !currentlyWarmingUp) {
    return { action: 'unused_final' };
  }

  const userGroup = getPositionLineGroup(userPosition);
  // Find best compatible teammate on pitch to replace
  const compatibleTeammates = blueOnPitch
    .filter((p) => !p.sentOff && !p.isCareerUser)
    .filter((p) => {
      const g = getPositionLineGroup(p.primaryPosition || p.role);
      if (userGroup === 'GK') return g === 'GK';
      if (g === 'GK') return false;
      if (g === userGroup) return true;
      if (userGroup === 'ATT' && g === 'MID') return true;
      if (userGroup === 'MID' && (g === 'ATT' || g === 'DEF')) return true;
      return false;
    })
    .sort((a, b) => {
      const aNeed =
        (a.isInjured ? 100 : 0) +
        (100 - a.stamina) * 0.7 +
        (7.0 - a.liveMatchRating) * 14 +
        (a.primaryPosition === userPosition ? 15 : 0);
      const bNeed =
        (b.isInjured ? 100 : 0) +
        (100 - b.stamina) * 0.7 +
        (7.0 - b.liveMatchRating) * 14 +
        (b.primaryPosition === userPosition ? 15 : 0);
      return bNeed - aNeed;
    });

  const targetOut = compatibleTeammates[0];
  if (!targetOut) return { action: 'wait' };

  // Emergency injury replacement happens immediately if compatible
  if (targetOut.isInjured && (targetOut.injurySeverity === 'moderate' || targetOut.injurySeverity === 'major')) {
    return {
      action: 'sub_on',
      replacePlayerId: targetOut.id,
      reason: 'injury',
      reasonLabel: getSubstitutionReasonLabel('injury'),
      coachMessage: `Get stripped immediately — ${targetOut.name} can't continue, you're going on!`,
    };
  }

  // If already warming up for >= 4 match minutes, bring the user on!
  if (currentlyWarmingUp && warmupStartedMinute != null && matchMinute - warmupStartedMinute >= 4) {
    const reason: SubstitutionReason = isManagedReturn
      ? 'managed_minutes'
      : goalDiff < 0 && userGroup === 'ATT'
        ? 'chase_goal'
        : goalDiff > 0 && userGroup === 'DEF'
          ? 'protect_lead'
          : targetOut.stamina < 45
            ? 'fatigue'
            : 'tactical';
    return {
      action: 'sub_on',
      replacePlayerId: targetOut.id,
      reason,
      reasonLabel: getSubstitutionReasonLabel(reason),
      coachMessage: isManagedReturn
        ? `Easy into the tempo — give us a sharp final ${Math.max(10, 90 - matchMinute)} minutes.`
        : `You're coming on for ${targetOut.name} — make an impact out there!`,
    };
  }

  if (currentlyWarmingUp) return { action: 'wait' };

  // Goalkeepers almost never get subbed on unless injured
  if (userGroup === 'GK') return { action: 'wait' };

  // Evaluate call-to-warmup probability window (54' .. 79')
  if (matchMinute < 54 || matchMinute > 80) return { action: 'wait' };

  // Compute call-up appetite score
  let appetite = 34;
  appetite += (managerTrust - 50) * 0.42;
  appetite += (managerRelationship - 50) * 0.22;
  appetite += (userOverall - targetOut.overall) * 1.4;
  appetite += (userFitness - 65) * 0.35;
  appetite -= Math.max(0, userFatigue - 48) * 0.65;
  if (targetOut.stamina < 48) appetite += 18;
  if (targetOut.liveMatchRating < 6.0) appetite += 15;
  if (goalDiff < 0 && (userGroup === 'ATT' || userGroup === 'MID')) appetite += 18;
  if (goalDiff > 0 && userGroup === 'DEF') appetite += 14;
  if (isManagedReturn && matchMinute >= 64) appetite += 16;
  if (matchMinute >= 68) appetite += 10;

  // Notice: if user is exhausted or manager trust is low and team is winning comfortably,
  // appetite stays below threshold and user may remain an unused sub!
  const requiredThreshold = 54 + randomRoll * 18;
  if (appetite >= requiredThreshold) {
    return {
      action: 'start_warmup',
      coachMessage: `Go warm up down the touchline — I'm getting you ready to come on shortly.`,
    };
  }

  return { action: 'wait' };
}

// ============================================================================
// POSITION-SPECIFIC MATCH STAMINA DRAIN MULTIPLIER
// ============================================================================

export function getPositionStaminaDrainMultiplier(role: string): number {
  const r = role.toUpperCase();
  if (r === 'GK') return 0.34;
  if (r === 'CB') return 0.84;
  if (r === 'CDM') return 1.02;
  if (r === 'LB' || r === 'RB' || r === 'LWB' || r === 'RWB') return 1.12;
  if (r === 'CM' || r === 'CAM') return 1.08;
  if (r === 'LW' || r === 'RW' || r === 'LM' || r === 'RM') return 1.15;
  if (r === 'ST' || r === 'CF') return 0.96;
  return 1.0;
}

// ============================================================================
// MANAGER & MEDICAL CONTEXTUAL MESSAGES (REUSING EXISTING EVENTS & PHONE)
// ============================================================================

export interface ContextualMedicalMessageSpec {
  id: string;
  senderKind: 'manager' | 'medical';
  senderName: string;
  title: string;
  body: string;
  severity: 'minor' | 'notable' | 'major';
  sentiment: 'positive' | 'negative' | 'neutral';
  category: 'match' | 'training' | 'club';
}

export function buildInjurySustainedNotice(params: {
  injury: CareerInjuryRecord;
  playerFirstName: string;
  clubName: string;
}): ContextualMedicalMessageSpec {
  const { injury, playerFirstName, clubName } = params;
  const days = injury.estimatedDaysTotal;
  return {
    id: `med-inj-${injury.id}`,
    senderKind: 'medical',
    senderName: `${clubName} Head Physio`,
    title: `Medical Report: ${injury.label}`,
    body: injury.canPlayWithKnock
      ? `${playerFirstName}, scans confirmed a ${injury.label.toLowerCase()} (~${days}d). You can continue with caution, though light recovery and physiotherapy will clear it faster.`
      : `${playerFirstName}, assessment confirmed a ${injury.severity} ${injury.label.toLowerCase()} (~${days} days out). Full pitch training is paused — report to the Club Medical Centre daily for rehab.`,
    severity: injury.severity === 'major' ? 'major' : injury.severity === 'moderate' ? 'notable' : 'minor',
    sentiment: 'negative',
    category: 'club',
  };
}

export function buildInjuryClearedNotice(params: {
  clearedInjury: CareerInjuryRecord;
  playerFirstName: string;
  clubName: string;
  managedMatches: number;
}): ContextualMedicalMessageSpec {
  const { clearedInjury, playerFirstName, clubName, managedMatches } = params;
  return {
    id: `med-clear-${clearedInjury.id}`,
    senderKind: 'medical',
    senderName: `${clubName} Head Physio`,
    title: `Medical Clearance: Back in Action`,
    body:
      managedMatches > 0
        ? `Great work in rehab, ${playerFirstName}. You're cleared from your ${clearedInjury.label.toLowerCase()}! The manager plans to ease you back on managed minutes for the next ${managedMatches} fixtures while sharpness rebuilds.`
        : `All clear, ${playerFirstName}! You've recovered fully from your ${clearedInjury.label.toLowerCase()} and are available for full squad selection.`,
    severity: 'notable',
    sentiment: 'positive',
    category: 'club',
  };
}

export function buildSelectionFeedbackNotice(params: {
  kind: 'benched_fatigue' | 'benched_form' | 'subbed_off_performance' | 'subbed_off_fatigue' | 'managed_return';
  managerName: string;
  playerFirstName: string;
  subMinute?: number;
  rating?: number;
}): ContextualMedicalMessageSpec {
  const { kind, managerName, playerFirstName, subMinute, rating } = params;
  switch (kind) {
    case 'benched_fatigue':
      return {
        id: `mgr-bench-fat-${Date.now()}`,
        senderKind: 'manager',
        senderName: managerName,
        title: 'Squad Rotation: Managing Your Load',
        body: `${playerFirstName}, your fatigue numbers are high right now. I'm starting you on the bench to protect your legs — stay ready to impact the second half and prioritise recovery.`,
        severity: 'minor',
        sentiment: 'neutral',
        category: 'match',
      };
    case 'benched_form':
      return {
        id: `mgr-bench-form-${Date.now()}`,
        senderKind: 'manager',
        senderName: managerName,
        title: 'Selection Talk: Fighting Back Into the XI',
        body: `${playerFirstName}, nobody walks into this XI on reputation alone. Your recent match ratings have dipped, so you're starting on the bench. Work hard in training and take your chance when called.`,
        severity: 'notable',
        sentiment: 'negative',
        category: 'match',
      };
    case 'subbed_off_performance':
      return {
        id: `mgr-sub-perf-${Date.now()}`,
        senderKind: 'manager',
        senderName: managerName,
        title: `Tactical Hook (${subMinute ?? 60}')`,
        body: `${playerFirstName}, I had to make the call at ${subMinute ?? 60}' (${(rating ?? 5.5).toFixed(1)} rating). Shake it off, study the session on the training pitch, and bounce back stronger next match.`,
        severity: 'notable',
        sentiment: 'negative',
        category: 'match',
      };
    case 'subbed_off_fatigue':
      return {
        id: `mgr-sub-fat-${Date.now()}`,
        senderKind: 'manager',
        senderName: managerName,
        title: `Substituted to Protect Fitness (${subMinute ?? 70}')`,
        body: `Good shift, ${playerFirstName}. You were running on empty by the ${subMinute ?? 70}th minute so I brought fresh legs on. Hit the recovery pool and get proper sleep before our next fixture.`,
        severity: 'minor',
        sentiment: 'neutral',
        category: 'match',
      };
    case 'managed_return':
    default:
      return {
        id: `mgr-managed-${Date.now()}`,
        senderKind: 'manager',
        senderName: managerName,
        title: 'Managed Return-to-Play Plan',
        body: `Good to have you back in the matchday squad, ${playerFirstName}. We're managing your minutes carefully so your fitness and sharpness climb back without risking a setback.`,
        severity: 'minor',
        sentiment: 'positive',
        category: 'match',
      };
  }
}

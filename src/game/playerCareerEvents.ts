import { careerRoster } from './aiLifecycle';
import {
  findOfflineClubById,
} from '../data/football/offlineDb';
import type { ClubMeta, PlayerRecord } from '../data/football/types';
import type {
  CareerMatchHistoryEntry,
  CareerPositionCode,
  PlayerCareerCumulativeStats,
} from './playerCareer';
import type { CareerSquadRole } from './playerCareerClub';
import type { PlayerCareerEconomyState } from './playerCareerFinance';
import type { PlayerCareerDevelopmentState } from './playerCareerTraining';
import {
  computeCareerFullDateLabel,
  formatEuroCurrency,
  type CareerTransferOffer,
  type PlayerCareerContract,
} from './playerCareerTransfers';

export type CareerEventCategory =
  | 'training'
  | 'match'
  | 'club'
  | 'transfer_contract'
  | 'personal_finance'
  | 'position_specific';

export type CareerEventSeverity = 'minor' | 'notable' | 'major';
export type CareerEventSentiment = 'positive' | 'negative' | 'neutral';
export type CareerEventSpeakerRole =
  | 'manager'
  | 'teammate'
  | 'coach'
  | 'agent'
  | 'board'
  | 'medical'
  | 'media'
  | 'sponsor';

export type CareerEventTriggerSource =
  | 'calendar_day'
  | 'pre_match'
  | 'post_match'
  | 'post_training'
  | 'transfer_offer'
  | 'contract_expiry'
  | 'club_event';

export interface CareerEventPortraitInfo {
  shirtNumber: number;
  skinTone: string;
  hairColor: string;
  isGoalkeeper: boolean;
}

export interface CareerEventChoiceEffects {
  deltaTrust?: number;
  deltaMorale?: number;
  deltaTeammateRel?: number;
  deltaReputation?: number;
  deltaFitness?: number;
  deltaFatigue?: number;
  deltaWallet?: number;
  deltaManagerRel?: number;
  deltaAgentRel?: number;
  deltaMediaRel?: number;
  deltaPopularity?: number;
  deltaFamilyRel?: number;
  deltaPartnerRel?: number;
  triggerPressConference?: boolean;
  attributeFocusProgress?: number;
  boostTransferInterest?: boolean;
  requestTransferListing?: boolean;
}

export interface CareerEventChoice {
  id: string;
  label: string;
  hint: string;
  outcomeMessage: string;
  effects: CareerEventChoiceEffects;
}

export interface CareerDynamicEvent {
  id: string;
  templateId: string;
  category: CareerEventCategory;
  severity: CareerEventSeverity;
  sentiment: CareerEventSentiment;
  title: string;
  description: string;
  dateLabel: string;
  weekNumber: number;
  dayIndex: number;
  absoluteDay: number;
  involvedClubId?: string;
  involvedClubName?: string;
  involvedPersonName?: string;
  speakerRole?: CareerEventSpeakerRole;
  triggerSource?: CareerEventTriggerSource;
  teammatePortrait?: CareerEventPortraitInfo;
  choices?: CareerEventChoice[];
  selectedChoiceId?: string | null;
  resolvedSummary?: string | null;
  appliedEffects?: string[];
  read: boolean;
  popupDismissed?: boolean;
  createdAt: string;
}

export interface PlayerCareerEventsState {
  events: CareerDynamicEvent[];
  unreadCount: number;
  teammateRelationship: number; // 0..100
  morale: number; // 0..100
  templateCooldowns: Record<string, number>; // templateId -> absoluteDay last triggered
  recentTemplateIds: string[];
  totalEventsGenerated: number;
  totalChoicesResolved: number;
}

export interface CareerEventUpcomingMatchInfo {
  opponentClubId: string;
  opponentName: string;
  isDerby: boolean;
  derbyName?: string;
  isImportant: boolean;
}

export interface CareerEventDerbyWinInfo {
  derbyName: string;
  opponentClubId: string;
  opponentName: string;
  scoreline: string;
}

export interface CareerEventNewTransferOfferInfo {
  clubId: string;
  clubName: string;
  weeklySalary: number;
}

export interface CareerEventLifeSummary {
  managerRel: number;
  agentRel: number;
  mediaRel: number;
  reputation: number;
  parentName?: string;
  partnerName?: string;
  hasPartner: boolean;
  nationalTeamName?: string | null;
  isCalledUp: boolean;
}

export interface CareerEventContext {
  careerId: string;
  player: PlayerRecord;
  position: CareerPositionCode;
  club: ClubMeta | null;
  squadRole: CareerSquadRole | null;
  development: PlayerCareerDevelopmentState;
  careerStats: PlayerCareerCumulativeStats;
  recentMatches: CareerMatchHistoryEntry[];
  contract: PlayerCareerContract | null;
  transferOffers: CareerTransferOffer[];
  economy: PlayerCareerEconomyState;
  eventsState: PlayerCareerEventsState;
  teammates: PlayerRecord[];
  competitorName: string;
  captainName: string;
  competitorRecord?: PlayerRecord | null;
  captainRecord?: PlayerRecord | null;
  weekNumber: number;
  dayIndex: number;
  absoluteDay: number;
  dateLabel: string;
  trophiesCount: number;
  upcomingMatchInfo?: CareerEventUpcomingMatchInfo | null;
  lastMatchWasDerbyWin?: CareerEventDerbyWinInfo | null;
  newTransferOffer?: CareerEventNewTransferOfferInfo | null;
  lifeSummary?: CareerEventLifeSummary | null;
  nowMs: number;
}

interface CareerEventTemplate {
  id: string;
  category: CareerEventCategory;
  severity: CareerEventSeverity;
  sentiment: CareerEventSentiment;
  cooldownDays: number;
  speakerRole?: CareerEventSpeakerRole;
  reactiveOnly?: boolean;
  isEligible: (ctx: CareerEventContext) => boolean;
  weight: (ctx: CareerEventContext) => number;
  build: (
    ctx: CareerEventContext,
    variantIdx: number
  ) => {
    title: string;
    description: string;
    involvedClubId?: string;
    involvedClubName?: string;
    involvedPersonName?: string;
    speakerRole?: CareerEventSpeakerRole;
    teammatePortrait?: CareerEventPortraitInfo;
    choices?: CareerEventChoice[];
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getPositionGroupForEvents(
  pos: CareerPositionCode
): 'GK' | 'DEF' | 'MID' | 'FWD' {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB' || pos === 'LB' || pos === 'RB') return 'DEF';
  if (pos === 'CDM' || pos === 'CM' || pos === 'CAM') return 'MID';
  return 'FWD';
}

export function createInitialCareerEventsState(params?: {
  clubId?: string | null;
  clubName?: string | null;
  squadRole?: CareerSquadRole | null;
  dateLabel?: string;
  nowMs?: number;
}): PlayerCareerEventsState {
  const clubName = params?.clubName;
  const nowIso = new Date(params?.nowMs ?? Date.now()).toISOString();
  const welcomeEvent: CareerDynamicEvent | null = clubName
    ? {
        id: `evt-welcome-${(params?.nowMs ?? 1).toString(36)}`,
        templateId: 'welcome_arrival',
        category: 'club',
        severity: 'notable',
        sentiment: 'positive',
        title: `First Day at ${clubName}`,
        description: `You reported to ${clubName}'s training complex to begin life as a ${
          params?.squadRole ?? 'new signing'
        }. Coaches and teammates are watching how quickly you settle into daily routines.`,
        dateLabel: params?.dateLabel ?? 'Mon, Jul 6, 2026',
        weekNumber: 1,
        dayIndex: 0,
        absoluteDay: 1,
        involvedClubId: params?.clubId ?? undefined,
        involvedClubName: clubName,
        involvedPersonName: `${clubName} Coaching Staff`,
        speakerRole: 'coach',
        triggerSource: 'club_event',
        read: false,
        popupDismissed: false,
        createdAt: nowIso,
      }
    : null;

  return {
    events: welcomeEvent ? [welcomeEvent] : [],
    unreadCount: welcomeEvent ? 1 : 0,
    teammateRelationship: 60,
    morale: 68,
    templateCooldowns: welcomeEvent ? { welcome_arrival: 1 } : {},
    recentTemplateIds: welcomeEvent ? ['welcome_arrival'] : [],
    totalEventsGenerated: welcomeEvent ? 1 : 0,
    totalChoicesResolved: 0,
  };
}

export function normalizeCareerEventsState(
  raw: Partial<PlayerCareerEventsState> | undefined | null
): PlayerCareerEventsState {
  if (!raw || typeof raw !== 'object') {
    return {
      events: [],
      unreadCount: 0,
      teammateRelationship: 60,
      morale: 68,
      templateCooldowns: {},
      recentTemplateIds: [],
      totalEventsGenerated: 0,
      totalChoicesResolved: 0,
    };
  }
  const events = Array.isArray(raw.events)
    ? raw.events.slice(0, 120).map((e) => {
        const hasPendingChoices = Boolean(
          e.choices && e.choices.length > 0 && !e.selectedChoiceId
        );
        const inferredDismissed =
          typeof e.popupDismissed === 'boolean'
            ? e.popupDismissed
            : Boolean(e.read && !hasPendingChoices);
        return {
          ...e,
          popupDismissed: inferredDismissed,
        };
      })
    : [];
  return {
    events,
    unreadCount: events.filter((e) => !e.read).length,
    teammateRelationship: clamp(Math.round(raw.teammateRelationship ?? 60), 0, 100),
    morale: clamp(Math.round(raw.morale ?? 68), 0, 100),
    templateCooldowns:
      raw.templateCooldowns && typeof raw.templateCooldowns === 'object'
        ? { ...raw.templateCooldowns }
        : {},
    recentTemplateIds: Array.isArray(raw.recentTemplateIds)
      ? raw.recentTemplateIds.slice(0, 24)
      : [],
    totalEventsGenerated: raw.totalEventsGenerated ?? events.length,
    totalChoicesResolved: raw.totalChoicesResolved ?? 0,
  };
}

const PORTRAIT_SKIN_PALETTE = ['#f2c2a2', '#d7a17b', '#b57b52', '#8a5534', '#e8b694'];
const PORTRAIT_HAIR_PALETTE = ['#1f1b18', '#3c2a1e', '#6b4728', '#141414', '#9c7138'];

function buildPortraitForPlayer(record: PlayerRecord | null | undefined): CareerEventPortraitInfo | undefined {
  if (!record) return undefined;
  const seed = hashSeed(record.id || record.fullName);
  return {
    shirtNumber: record.shirtNumber ?? (seed % 28) + 2,
    skinTone: record.skinTone ?? PORTRAIT_SKIN_PALETTE[seed % PORTRAIT_SKIN_PALETTE.length],
    hairColor: record.hairColor ?? PORTRAIT_HAIR_PALETTE[(seed >>> 4) % PORTRAIT_HAIR_PALETTE.length],
    isGoalkeeper: record.primaryPosition === 'GK',
  };
}

export function buildCareerEventContext(params: {
  squadOverrides?: import('./worldFootballNews').WorldSquadOverrides;
  careerId: string;
  player: PlayerRecord;
  clubId: string | null;
  squadRole: CareerSquadRole | null;
  development: PlayerCareerDevelopmentState;
  careerStats: PlayerCareerCumulativeStats;
  recentMatches: CareerMatchHistoryEntry[];
  contract: PlayerCareerContract | null;
  transferOffers: CareerTransferOffer[];
  economy: PlayerCareerEconomyState;
  eventsState: PlayerCareerEventsState;
  weekNumber: number;
  dayIndex: number;
  trophiesCount?: number;
  upcomingMatchInfo?: CareerEventUpcomingMatchInfo | null;
  lastMatchWasDerbyWin?: CareerEventDerbyWinInfo | null;
  newTransferOffer?: CareerEventNewTransferOfferInfo | null;
  lifeSummary?: CareerEventLifeSummary | null;
  nowMs?: number;
}): CareerEventContext {
  const club = params.clubId ? findOfflineClubById(params.clubId) ?? null : null;
  const squad = club ? careerRoster(club.id, params.squadOverrides) : [];
  const teammates = squad.filter((p) => p.id !== params.player.id);
  const posGroup = getPositionGroupForEvents(params.player.primaryPosition as CareerPositionCode);
  const samePosMate =
    teammates.find((t) => t.primaryPosition === params.player.primaryPosition) ??
    teammates.find(
      (t) => getPositionGroupForEvents(t.primaryPosition as CareerPositionCode) === posGroup
    ) ??
    teammates[0] ??
    null;
  const captain =
    [...teammates].sort((a, b) => b.age * 1.4 + b.overall - (a.age * 1.4 + a.overall))[0] ??
    samePosMate;

  const absoluteDay = Math.max(1, (params.weekNumber - 1) * 7 + params.dayIndex + 1);
  return {
    careerId: params.careerId,
    player: params.player,
    position: params.player.primaryPosition as CareerPositionCode,
    club,
    squadRole: params.squadRole,
    development: params.development,
    careerStats: params.careerStats,
    recentMatches: params.recentMatches,
    contract: params.contract,
    transferOffers: params.transferOffers,
    economy: params.economy,
    eventsState: params.eventsState,
    teammates,
    competitorName: samePosMate?.fullName ?? 'a senior squad rival',
    captainName: captain?.fullName ?? 'the club captain',
    competitorRecord: samePosMate,
    captainRecord: captain,
    weekNumber: params.weekNumber,
    dayIndex: params.dayIndex,
    absoluteDay,
    dateLabel: computeCareerFullDateLabel(params.weekNumber, params.dayIndex),
    trophiesCount: params.trophiesCount ?? 0,
    upcomingMatchInfo: params.upcomingMatchInfo ?? null,
    lastMatchWasDerbyWin: params.lastMatchWasDerbyWin ?? null,
    newTransferOffer: params.newTransferOffer ?? null,
    lifeSummary: params.lifeSummary ?? null,
    nowMs: params.nowMs ?? Date.now(),
  };
}

// ============================================================================
// CONTEXTUAL EVENT TEMPLATES LIBRARY (OFFLINE AI-INSPIRED ENGINE)
// ============================================================================

const EVENT_TEMPLATES: readonly CareerEventTemplate[] = [
  // -------------------- TRAINING EVENTS --------------------
  {
    id: 'trn_coach_compliments_progress',
    category: 'training',
    severity: 'minor',
    sentiment: 'positive',
    cooldownDays: 9,
    isEligible: (ctx) =>
      Boolean(ctx.club) &&
      ctx.development.trainingHistory.length >= 1 &&
      (ctx.development.trainingHistory[0]?.qualityScore ?? 0) >= 72,
    weight: (ctx) =>
      (ctx.development.trainingHistory[0]?.qualityScore ?? 0) >= 86 ? 26 : 16,
    build: (ctx, v) => {
      const last = ctx.development.trainingHistory[0];
      const clubName = ctx.club?.shortName ?? 'the club';
      const variants = [
        {
          title: 'Coach Praises Training Sharpness',
          description: `First-team coaches at ${clubName} pulled you aside after ${last?.activityName ?? 'training'} (${last?.qualityScore ?? 80}/100) to praise your tempo and focus.`,
        },
        {
          title: 'Positive Coaching Staff Report',
          description: `Assistant staff highlighted your recent improvement in ${last?.category ?? ctx.position} drills during today's briefing with the ${clubName} manager.`,
        },
      ];
      const pick = variants[v % variants.length];
      return {
        ...pick,
        involvedClubName: ctx.club?.name,
        involvedPersonName: `${clubName} Coaching Staff`,
      };
    },
  },
  {
    id: 'trn_manager_criticises_session',
    category: 'training',
    severity: 'notable',
    sentiment: 'negative',
    cooldownDays: 12,
    isEligible: (ctx) =>
      Boolean(ctx.club) &&
      ctx.development.trainingHistory.length >= 1 &&
      ((ctx.development.trainingHistory[0]?.qualityScore ?? 80) < 64 ||
        ctx.development.fatigue >= 78),
    weight: () => 22,
    build: (ctx) => {
      const clubName = ctx.club?.name ?? 'the club';
      return {
        title: 'Manager Demands Higher Training Standards',
        description: `The ${clubName} manager voiced frustration after a sluggish training block, noting your intensity dropped when fatigue set in. How do you respond?`,
        involvedClubName: clubName,
        involvedPersonName: `${ctx.club?.shortName ?? 'Club'} Manager`,
        choices: [
          {
            id: 'own_it',
            label: 'Accept feedback & book extra video study',
            hint: 'Shows maturity (+Trust, +Morale)',
            outcomeMessage:
              'You thanked the manager for the honesty and reviewed tactical clips after training.',
            effects: { deltaTrust: 3, deltaMorale: 2, attributeFocusProgress: 6 },
          },
          {
            id: 'push_back',
            label: 'Explain heavy workload & request recovery focus',
            hint: 'Protects fitness (-1 Trust, +Fitness)',
            outcomeMessage:
              'The staff trimmed your sprint load slightly while noting your candid feedback.',
            effects: { deltaTrust: -1, deltaFitness: 4, deltaFatigue: -5 },
          },
          {
            id: 'stay_silent',
            label: 'Keep your head down and let pitches talk',
            hint: 'Steady neutral path (+1 Trust)',
            outcomeMessage: 'You quietly doubled down on the next session without friction.',
            effects: { deltaTrust: 1, deltaMorale: -1 },
          },
        ],
      };
    },
  },
  {
    id: 'trn_teammate_skill_challenge',
    category: 'training',
    severity: 'minor',
    sentiment: 'neutral',
    cooldownDays: 10,
    isEligible: (ctx) => Boolean(ctx.club) && ctx.teammates.length >= 2,
    weight: () => 18,
    build: (ctx, v) => {
      const rival = ctx.competitorName;
      const drillFocus =
        ctx.position === 'GK'
          ? 'reflex shot-stopping'
          : ctx.position === 'ST' || ctx.position === 'CF'
            ? 'first-time box finishing'
            : ctx.position === 'CB' || ctx.position === 'LB' || ctx.position === 'RB'
              ? '1v1 recovery defending'
              : 'one-touch passing triangles';
      const variants = [
        {
          title: `${rival} Proposes Post-Session Challenge`,
          description: `${rival} challenged you to stay behind for 20 minutes of ${drillFocus} duels after main training wrapped.`,
        },
        {
          title: `Extra ${drillFocus} Duel with ${rival}`,
          description: `After main drills, ${rival} asked if you wanted a competitive accuracy contest before heading inside.`,
        },
      ];
      const pick = variants[v % variants.length];
      return {
        ...pick,
        involvedClubName: ctx.club?.name,
        involvedPersonName: rival,
        choices: [
          {
            id: 'accept_challenge',
            label: 'Accept the extra duel',
            hint: 'Builds camaraderie & skill (+Teammate Rel, +Skill, +Fatigue)',
            outcomeMessage: `You and ${rival} pushed each other hard for 20 extra minutes.`,
            effects: {
              deltaTeammateRel: 4,
              deltaMorale: 2,
              deltaFatigue: 4,
              attributeFocusProgress: 9,
            },
          },
          {
            id: 'decline_recover',
            label: 'Save legs for upcoming matchday',
            hint: 'Prioritizes condition (+Fitness, -Fatigue)',
            outcomeMessage: `${rival} nodded and you prioritized ice baths and stretching.`,
            effects: { deltaFitness: 3, deltaFatigue: -4, deltaTeammateRel: -1 },
          },
        ],
      };
    },
  },
  {
    id: 'trn_staff_weakness_plan',
    category: 'training',
    severity: 'minor',
    sentiment: 'neutral',
    cooldownDays: 13,
    isEligible: (ctx) => Boolean(ctx.club) && ctx.development.potential > ctx.player.overall + 3,
    weight: () => 14,
    build: (ctx) => {
      const targetArea =
        ctx.position === 'GK'
          ? 'command of crosses and long distribution'
          : ctx.position === 'ST' || ctx.position === 'CF'
            ? 'weak-foot composure under pressure'
            : ctx.position === 'LW' || ctx.position === 'RW'
              ? 'cut-back crossing accuracy'
              : ctx.position === 'CM' || ctx.position === 'CAM' || ctx.position === 'CDM'
                ? 'scanning before receiving between lines'
                : 'body positioning on counter-attacks';
      return {
        title: 'Individual Development Plan Check-In',
        description: `Performance analysts at ${ctx.club?.shortName ?? 'the club'} recommended devoting extra focus to ${targetArea} to unlock your ${ctx.development.potential} potential ceiling.`,
        involvedClubName: ctx.club?.name,
        involvedPersonName: 'Individual Development Coach',
      };
    },
  },
  {
    id: 'trn_workload_warning',
    category: 'training',
    severity: 'notable',
    sentiment: 'negative',
    cooldownDays: 8,
    isEligible: (ctx) => Boolean(ctx.club) && ctx.development.fatigue >= 68,
    weight: (ctx) => (ctx.development.fatigue >= 80 ? 30 : 18),
    build: (ctx) => ({
      title: 'Sports Science Flags Rising Fatigue',
      description: `Club GPS data shows your muscle fatigue at ${ctx.development.fatigue}%. Medical staff advised taking a lighter recovery rhythm before the next fixture.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: 'Head of Sports Science',
      choices: [
        {
          id: 'follow_medical',
          label: 'Follow recovery protocol',
          hint: 'Recovers fitness & reduces fatigue',
          outcomeMessage: 'You completed pool recovery and soft-tissue treatment.',
          effects: { deltaFitness: 6, deltaFatigue: -10, deltaMorale: 1 },
        },
        {
          id: 'push_through',
          label: 'Push through full intensity anyway',
          hint: 'Impresses grit (+Trust) at fatigue cost',
          outcomeMessage: 'The manager admired your hunger, though legs remain heavy.',
          effects: { deltaTrust: 2, deltaFatigue: 4, deltaFitness: -3 },
        },
      ],
    }),
  },

  // -------------------- MATCH REACTION EVENTS --------------------
  {
    id: 'mat_manager_praises_standout',
    category: 'match',
    severity: 'notable',
    sentiment: 'positive',
    cooldownDays: 9,
    isEligible: (ctx) =>
      Boolean(ctx.club) &&
      ctx.recentMatches.length > 0 &&
      ctx.recentMatches[0].minutesPlayed > 0 &&
      ctx.recentMatches[0].rating >= 7.7,
    weight: (ctx) => (ctx.recentMatches[0]?.rating >= 8.4 ? 32 : 22),
    build: (ctx, v) => {
      const m = ctx.recentMatches[0];
      const variants = [
        {
          title: `Manager Applauds Display vs ${m.opponentCode}`,
          description: `Following your ${m.rating.toFixed(1)}-rated performance against ${m.opponentName}, the ${ctx.club?.shortName ?? ''} boss singled out your contribution in the team debrief.`,
        },
        {
          title: 'Dressing Room Plaudits After Matchday',
          description: `Senior teammates and coaching staff praised how you influenced the ${m.homeScore}–${m.awayScore} tie against ${m.opponentName} (${m.rating.toFixed(1)} rating).`,
        },
      ];
      return {
        ...variants[v % variants.length],
        involvedClubName: ctx.club?.name,
        involvedPersonName: `${ctx.club?.shortName ?? 'Club'} Manager`,
      };
    },
  },
  {
    id: 'mat_disappointing_match_review',
    category: 'match',
    severity: 'notable',
    sentiment: 'negative',
    cooldownDays: 11,
    isEligible: (ctx) =>
      Boolean(ctx.club) &&
      ctx.recentMatches.length > 0 &&
      ctx.recentMatches[0].minutesPlayed >= 20 &&
      ctx.recentMatches[0].rating < 6.0,
    weight: () => 26,
    build: (ctx) => {
      const m = ctx.recentMatches[0];
      return {
        title: `Tactical Criticism After ${m.opponentCode} Match`,
        description: `The manager reviewed clips from the ${m.opponentName} match (${m.rating.toFixed(1)} rating) and stressed that sharper decision-making is needed to keep your shirt.`,
        involvedClubName: ctx.club?.name,
        involvedPersonName: `${ctx.club?.shortName ?? 'Club'} Manager`,
        choices: [
          {
            id: 'analyze_mistakes',
            label: 'Request extra tactical clip breakdown',
            hint: 'Rebuilds trust (+3 Trust, +2 Morale)',
            outcomeMessage: 'You worked through key moments with the analyst team.',
            effects: { deltaTrust: 3, deltaMorale: 2, attributeFocusProgress: 5 },
          },
          {
            id: 'back_yourself',
            label: 'Promise an immediate reaction next match',
            hint: 'Confident stance (+1 Trust, +3 Morale)',
            outcomeMessage: 'The manager challenged you to prove it on the pitch.',
            effects: { deltaTrust: 1, deltaMorale: 3 },
          },
        ],
      };
    },
  },
  {
    id: 'mat_limited_minutes_frustration',
    category: 'match',
    severity: 'notable',
    sentiment: 'negative',
    cooldownDays: 14,
    isEligible: (ctx) =>
      Boolean(ctx.club) &&
      ctx.weekNumber >= 2 &&
      (ctx.squadRole === 'Development Prospect' ||
        ctx.squadRole === 'Squad Player' ||
        ctx.economy.managerTrust < 46),
    weight: () => 16,
    build: (ctx) => ({
      title: 'Limited Playing Time Discussion',
      description: `With ${ctx.competitorName} currently holding the starting spot at ${ctx.position}, your pitch minutes have been scarce. Do you knock on the manager's door?`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: `${ctx.club?.shortName ?? 'Club'} Manager`,
      choices: [
        {
          id: 'request_minutes',
          label: 'Professionally ask for a clearer path to minutes',
          hint: 'Outcome depends on trust/form (+2/-2 Trust, +Interest)',
          outcomeMessage:
            ctx.economy.managerTrust >= 45
              ? 'The manager appreciated your hunger and promised cup rotation opportunities.'
              : 'The manager told you starting shirts must be earned in training first.',
          effects: {
            deltaTrust: ctx.economy.managerTrust >= 45 ? 2 : -2,
            deltaMorale: ctx.economy.managerTrust >= 45 ? 3 : -2,
            boostTransferInterest: true,
          },
        },
        {
          id: 'stay_patient',
          label: 'Stay patient & prove value on training ground',
          hint: 'Respected professionalism (+3 Trust)',
          outcomeMessage: 'Coaches noted your selfless squad-first attitude.',
          effects: { deltaTrust: 3, deltaTeammateRel: 2, deltaMorale: -1 },
        },
      ],
    }),
  },

  // -------------------- POSITION-SPECIFIC EVENTS --------------------
  {
    id: 'pos_gk_box_command',
    category: 'position_specific',
    severity: 'notable',
    sentiment: 'positive',
    cooldownDays: 12,
    isEligible: (ctx) =>
      ctx.position === 'GK' &&
      ctx.careerStats.appearances >= 1 &&
      ctx.recentMatches.some((m) => m.minutesPlayed > 0 && (m.saves >= 2 || m.rating >= 7.0)),
    weight: () => 24,
    build: (ctx) => ({
      title: 'Goalkeeper Coach Praises Area Command',
      description: `Your goalkeeper coach commended how decisively you organized the back four and claimed aerial balls in recent outings for ${ctx.club?.shortName ?? 'your side'}.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: 'Goalkeeping Coach',
    }),
  },
  {
    id: 'pos_gk_distribution_drill',
    category: 'position_specific',
    severity: 'minor',
    sentiment: 'neutral',
    cooldownDays: 11,
    isEligible: (ctx) => ctx.position === 'GK' && Boolean(ctx.club),
    weight: () => 18,
    build: (ctx) => ({
      title: 'Sweeper-Keeper Distribution Focus',
      description: `Coaches want ${ctx.club?.shortName ?? 'the team'} to play out from the back faster. You've been invited to extra ball-playing drills with the centre-backs.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: 'Goalkeeping Coach',
      choices: [
        {
          id: 'join_cb_drill',
          label: 'Run extra passing drill with defenders',
          hint: '+GK skill progress, +Teammate chemistry',
          outcomeMessage: 'Your clipped passes to the full-backs drew applause.',
          effects: {
            deltaTeammateRel: 3,
            deltaTrust: 2,
            deltaFatigue: 3,
            attributeFocusProgress: 8,
          },
        },
        {
          id: 'prioritize_reflexes',
          label: 'Stick to pure shot-stopping reps',
          hint: 'Focused reflex sharpness (+Skill)',
          outcomeMessage: 'You focused strictly on close-range reaction saves.',
          effects: { attributeFocusProgress: 6, deltaMorale: 1 },
        },
      ],
    }),
  },
  {
    id: 'pos_def_concentration_warning',
    category: 'position_specific',
    severity: 'notable',
    sentiment: 'negative',
    cooldownDays: 13,
    isEligible: (ctx) =>
      getPositionGroupForEvents(ctx.position) === 'DEF' &&
      ctx.careerStats.appearances >= 1 &&
      ctx.recentMatches[0]?.minutesPlayed > 0 &&
      ctx.recentMatches[0].rating < 6.6,
    weight: () => 22,
    build: (ctx) => ({
      title: 'Defensive Line Concentration Check',
      description: `Tactical staff flagged momentary ball-watching across the back line against ${ctx.recentMatches[0]?.opponentName ?? 'recent opponents'}. Tightening offside spacing is this week's priority.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: 'Defensive Unit Coach',
    }),
  },
  {
    id: 'pos_def_clean_sheet_praise',
    category: 'position_specific',
    severity: 'notable',
    sentiment: 'positive',
    cooldownDays: 11,
    isEligible: (ctx) =>
      getPositionGroupForEvents(ctx.position) === 'DEF' &&
      ctx.careerStats.cleanSheets >= 1 &&
      ctx.recentMatches.length > 0 &&
      ctx.recentMatches[0].rating >= 7.1,
    weight: () => 24,
    build: (ctx) => ({
      title: 'Defensive Authority Highlighted in Media',
      description: `Local pundits praised your positional discipline and clean defensive interventions at ${ctx.position} for ${ctx.club?.name ?? 'your club'}.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: 'Matchday Analysts',
    }),
  },
  {
    id: 'pos_mid_tempo_control',
    category: 'position_specific',
    severity: 'notable',
    sentiment: 'positive',
    cooldownDays: 11,
    isEligible: (ctx) =>
      getPositionGroupForEvents(ctx.position) === 'MID' &&
      ctx.careerStats.appearances >= 1 &&
      ctx.recentMatches.length > 0 &&
      ctx.recentMatches[0].rating >= 7.1,
    weight: () => 24,
    build: (ctx) => ({
      title: 'Midfield Tempo Control Praised',
      description: `Coaching staff noted how effectively you dictated transitions and connected midfield phases at ${ctx.position} in ${ctx.club?.shortName ?? 'the team'}'s recent win.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: `${ctx.club?.shortName ?? 'Club'} Manager`,
    }),
  },
  {
    id: 'pos_mid_vertical_challenge',
    category: 'position_specific',
    severity: 'minor',
    sentiment: 'neutral',
    cooldownDays: 12,
    isEligible: (ctx) =>
      getPositionGroupForEvents(ctx.position) === 'MID' && Boolean(ctx.club),
    weight: () => 18,
    build: (ctx) => ({
      title: 'Coach Urges Braver Forward Passing',
      description: `The ${ctx.club?.shortName ?? 'club'} tactical coach encouraged you to attempt more line-breaking through balls rather than always playing safe sideways passes.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: 'Midfield Coach',
    }),
  },
  {
    id: 'pos_fwd_finishing_challenge',
    category: 'position_specific',
    severity: 'notable',
    sentiment: 'neutral',
    cooldownDays: 11,
    isEligible: (ctx) =>
      getPositionGroupForEvents(ctx.position) === 'FWD' && Boolean(ctx.club),
    weight: (ctx) =>
      ctx.careerStats.appearances >= 2 && ctx.careerStats.goals === 0 ? 28 : 16,
    build: (ctx) => ({
      title: 'Finishing & Box Movement Challenge',
      description: `Attacking coach set a targeted finishing standard for ${ctx.position} players this week: sharpen near-post runs and cut wasted half-chances inside the penalty box.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: 'Attacking Coach',
      choices: [
        {
          id: 'extra_finishing',
          label: 'Complete extra 1-touch finishing block',
          hint: 'Boosts forward sharpness (+Skill, +2 Trust, +3 Fatigue)',
          outcomeMessage: 'Your clinical shooting late in training turned heads.',
          effects: {
            deltaTrust: 2,
            deltaFatigue: 3,
            deltaMorale: 2,
            attributeFocusProgress: 10,
          },
        },
        {
          id: 'linkup_focus',
          label: 'Work on movement & creating space for wingers',
          hint: 'Improves chemistry (+Teammate Rel, +Skill)',
          outcomeMessage: 'Your decoy runs opened big gaps in training patterns.',
          effects: {
            deltaTeammateRel: 3,
            attributeFocusProgress: 6,
            deltaMorale: 1,
          },
        },
      ],
    }),
  },

  // -------------------- CLUB EVENTS --------------------
  {
    id: 'clb_teammate_injury_opening',
    category: 'club',
    severity: 'notable',
    sentiment: 'neutral',
    cooldownDays: 18,
    isEligible: (ctx) => Boolean(ctx.club) && ctx.teammates.length >= 2,
    weight: () => 14,
    build: (ctx) => ({
      title: `Squad Knock Rules Out ${ctx.competitorName} Temporarily`,
      description: `${ctx.competitorName} picked up a minor training knock and may sit out upcoming drills. Coaches are evaluating backup options at ${ctx.position}.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: ctx.competitorName,
      choices: [
        {
          id: 'support_mate',
          label: 'Check in on teammate & offer encouragement',
          hint: '+Teammate Relationship, +Morale',
          outcomeMessage: `${ctx.competitorName} appreciated the gesture in the treatment room.`,
          effects: { deltaTeammateRel: 4, deltaMorale: 2 },
        },
        {
          id: 'seize_spot',
          label: 'Stay locked in to seize the starting shirt',
          hint: '+Trust, slight chemistry dip',
          outcomeMessage: 'You delivered relentless intensity in the afternoon tactical block.',
          effects: { deltaTrust: 3, deltaTeammateRel: -1, attributeFocusProgress: 5 },
        },
      ],
    }),
  },
  {
    id: 'clb_new_rival_competition',
    category: 'club',
    severity: 'major',
    sentiment: 'neutral',
    cooldownDays: 26,
    isEligible: (ctx) => Boolean(ctx.club) && ctx.weekNumber >= 3,
    weight: () => 10,
    build: (ctx) => ({
      title: `${ctx.club?.shortName ?? 'Club'} Scouts New ${ctx.position} Depth`,
      description: `Sporting directors at ${ctx.club?.name ?? 'the club'} brought an extra ${ctx.position} option into first-team training to intensify internal competition.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: `${ctx.club?.shortName ?? 'Club'} Sporting Director`,
    }),
  },
  {
    id: 'clb_tactical_formation_shift',
    category: 'club',
    severity: 'notable',
    sentiment: 'neutral',
    cooldownDays: 16,
    isEligible: (ctx) => Boolean(ctx.club) && ctx.weekNumber >= 2,
    weight: () => 13,
    build: (ctx) => ({
      title: 'Manager Tweaks Pressing & Shape Rules',
      description: `${ctx.club?.name ?? 'Your club'} spent today's tactical walkthrough adjusting pressing triggers and midfield compactness ahead of the next match block.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: `${ctx.club?.shortName ?? 'Club'} Manager`,
    }),
  },
  {
    id: 'clb_tough_fixture_run',
    category: 'club',
    severity: 'notable',
    sentiment: 'neutral',
    cooldownDays: 18,
    isEligible: (ctx) => Boolean(ctx.club) && ctx.weekNumber >= 2,
    weight: () => 12,
    build: (ctx) => ({
      title: 'Crucial Fixture Run Ahead',
      description: `With decisive ${ctx.contract?.leagueName ?? 'league'} fixtures clustered over the coming weeks, ${ctx.captainName} rallied the ${ctx.club?.shortName ?? 'club'} dressing room for total focus.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: ctx.captainName,
    }),
  },
  {
    id: 'clb_captain_announced',
    category: 'club',
    severity: 'notable',
    sentiment: 'positive',
    cooldownDays: 28,
    isEligible: (ctx) => Boolean(ctx.club) && ctx.weekNumber >= 2,
    weight: () => 9,
    build: (ctx) => ({
      title: `${ctx.captainName} Confirmed as Matchday Skipper`,
      description: `The ${ctx.club?.name ?? 'club'} squad backed ${ctx.captainName} to wear the armband across upcoming fixtures, bringing calm leadership to younger squad members.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: ctx.captainName,
    }),
  },
  {
    id: 'clb_new_head_coach_rumor',
    category: 'club',
    severity: 'major',
    sentiment: 'neutral',
    cooldownDays: 32,
    isEligible: (ctx) =>
      Boolean(ctx.club) &&
      ctx.weekNumber >= 5 &&
      ctx.careerStats.appearances >= 3 &&
      ctx.economy.managerTrust < 42,
    weight: () => 9,
    build: (ctx) => ({
      title: 'Board Weighs Coaching Reset Amid Mixed Results',
      description: `A tactical reshuffle on the ${ctx.club?.name ?? 'club'} bench has given fringe players renewed hope of earning a clean slate.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: `${ctx.club?.shortName ?? 'Club'} Board`,
    }),
  },
  {
    id: 'clb_dressing_room_unity',
    category: 'club',
    severity: 'minor',
    sentiment: 'positive',
    cooldownDays: 12,
    isEligible: (ctx) => Boolean(ctx.club) && ctx.eventsState.teammateRelationship >= 58,
    weight: () => 15,
    build: (ctx) => ({
      title: 'Team Dinner Lifts Dressing Room Spirits',
      description: `${ctx.captainName} organized an informal squad meal after training, helping newcomers bond with senior ${ctx.club?.shortName ?? 'club'} veterans.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: ctx.captainName,
    }),
  },

  // -------------------- TRANSFER & CONTRACT EVENTS --------------------
  {
    id: 'trf_club_interest_report',
    category: 'transfer_contract',
    severity: 'notable',
    sentiment: 'positive',
    cooldownDays: 14,
    isEligible: (ctx) =>
      ctx.transferOffers.length > 0 &&
      (ctx.careerStats.appearances >= 1 || ctx.economy.isFreeAgent),
    weight: () => 16,
    build: (ctx) => {
      const topOffer = ctx.transferOffers[0];
      return {
        title: `Scouts from ${topOffer.clubName} Track Progress`,
        description: `Your agent Marco Bellini reports that ${topOffer.clubName} (${topOffer.leagueName}) has kept scouts briefed on your ${ctx.position} form (${formatEuroCurrency(
          topOffer.proposedWeeklySalary
        )}/wk projected package).`,
        involvedClubName: topOffer.clubName,
        involvedPersonName: 'Marco Bellini (Agent)',
        choices: [
          {
            id: 'stay_committed',
            label: `Reaffirm focus on ${ctx.club?.shortName ?? 'current goals'}`,
            hint: '+Manager Trust',
            outcomeMessage: 'Your agent kept external chatter quiet so you can focus.',
            effects: { deltaTrust: 3, deltaMorale: 1 },
          },
          {
            id: 'keep_door_open',
            label: 'Tell agent to keep lines open with suitors',
            hint: '+Reputation & Morale (-1 Trust)',
            outcomeMessage: 'Marco Bellini assured interested scouts you are listening.',
            effects: { deltaReputation: 1, deltaMorale: 2, deltaTrust: -1, boostTransferInterest: true },
          },
        ],
      };
    },
  },
  {
    id: 'trf_contract_extension_talks',
    category: 'transfer_contract',
    severity: 'notable',
    sentiment: 'positive',
    cooldownDays: 20,
    isEligible: (ctx) =>
      Boolean(ctx.contract) &&
      !ctx.economy.isFreeAgent &&
      (ctx.contract?.matchesRemainingUntilExpiry ?? 30) <= 14 &&
      ctx.economy.managerTrust >= 52 &&
      ctx.careerStats.appearances >= 2,
    weight: () => 18,
    build: (ctx) => ({
      title: `${ctx.club?.shortName ?? 'Club'} Signals Interest in Contract Talks`,
      description: `Sporting directors at ${ctx.club?.name ?? 'your club'} are pleased with your trajectory and indicated openness to reviewing improved contract terms in the Club Hub.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: `${ctx.club?.shortName ?? 'Club'} Sporting Director`,
    }),
  },
  {
    id: 'trf_contract_expiry_alert',
    category: 'transfer_contract',
    severity: 'major',
    sentiment: 'negative',
    cooldownDays: 16,
    isEligible: (ctx) =>
      Boolean(ctx.contract) &&
      !ctx.economy.isFreeAgent &&
      (ctx.contract?.matchesRemainingUntilExpiry ?? 30) <= 6,
    weight: () => 28,
    build: (ctx) => ({
      title: 'Contract Entering Final Matches',
      description: `Only ${ctx.contract?.matchesRemainingUntilExpiry ?? 0} contract fixtures remain before ${ctx.contract?.expiryDate ?? 'expiry'}. Check the Club tab to weigh a renewal or prepare for Free Agency.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: 'Marco Bellini (Agent)',
    }),
  },
  {
    id: 'trf_club_reassesses_future',
    category: 'transfer_contract',
    severity: 'notable',
    sentiment: 'neutral',
    cooldownDays: 18,
    isEligible: (ctx) =>
      Boolean(ctx.contract) &&
      !ctx.economy.isFreeAgent &&
      (ctx.economy.managerTrust < 32 || ctx.economy.isTransferListed),
    weight: () => 22,
    build: (ctx) => ({
      title: 'Board Reassesses Your Long-Term Role',
      description: `With Manager Trust sitting at ${ctx.economy.managerTrust}%, ${ctx.club?.name ?? 'the club'} may listen to loan or transfer proposals unless training and match form climb sharply.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: `${ctx.club?.shortName ?? 'Club'} Board`,
    }),
  },

  // -------------------- PERSONAL & FINANCIAL EVENTS --------------------
  {
    id: 'fin_sponsorship_opportunity',
    category: 'personal_finance',
    severity: 'notable',
    sentiment: 'positive',
    cooldownDays: 20,
    isEligible: (ctx) =>
      ctx.economy.reputation >= 20 &&
      ctx.economy.sponsorships.some(
        (s) =>
          s.status === 'available' &&
          ctx.economy.reputation >= s.minReputation &&
          ctx.player.overall >= s.minOverall
      ),
    weight: () => 16,
    build: (ctx) => {
      const deal = ctx.economy.sponsorships.find(
        (s) =>
          s.status === 'available' &&
          ctx.economy.reputation >= s.minReputation &&
          ctx.player.overall >= s.minOverall
      );
      return {
        title: `Endorsement Inquiry: ${deal?.sponsorName ?? 'Brand Partner'}`,
        description: `${deal?.sponsorName ?? 'A commercial brand'} contacted your agency regarding a ${formatEuroCurrency(
          deal?.weeklyIncome ?? 1_200
        )}/wk endorsement package. Visit the Finance Hub to review and sign if interested.`,
        involvedPersonName: deal?.sponsorName ?? 'Commercial Agency',
      };
    },
  },
  {
    id: 'fin_local_business_pitch',
    category: 'personal_finance',
    severity: 'minor',
    sentiment: 'neutral',
    cooldownDays: 20,
    isEligible: (ctx) =>
      ctx.economy.walletBalance >= 38_000 &&
      ctx.economy.businesses.some((b) => !b.owned && ctx.economy.walletBalance >= b.purchaseCost),
    weight: () => 13,
    build: (ctx) => {
      const biz = ctx.economy.businesses.find(
        (b) => !b.owned && ctx.economy.walletBalance >= b.purchaseCost
      );
      return {
        title: `Venture Pitch: ${biz?.name ?? 'Local Business'}`,
        description: `Local founders pitched an equity stake in ${biz?.name ?? 'a regional venture'} (${formatEuroCurrency(
          biz?.purchaseCost ?? 45_000
        )} entry). Profits and losses settle weekly inside the Finance Hub.`,
        involvedPersonName: biz?.name ?? 'Investment Advisory',
      };
    },
  },
  {
    id: 'fin_community_charity_clinic',
    category: 'personal_finance',
    severity: 'minor',
    sentiment: 'positive',
    cooldownDays: 15,
    isEligible: (ctx) => Boolean(ctx.club) && ctx.economy.walletBalance >= 3_000,
    weight: () => 15,
    build: (ctx) => ({
      title: 'Youth Academy & Charity Clinic Invitation',
      description: `The ${ctx.club?.shortName ?? 'club'} community foundation invited you to headline an evening coaching clinic for local youth players.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: `${ctx.club?.shortName ?? 'Club'} Community Foundation`,
      choices: [
        {
          id: 'attend_clinic',
          label: 'Attend & donate €1,500 in gear',
          hint: '+3 Reputation, +2 Teammate Rel, -€1,500',
          outcomeMessage: 'Local families cheered your appearance and press praised your generosity.',
          effects: {
            deltaReputation: 3,
            deltaTeammateRel: 2,
            deltaMorale: 3,
            deltaWallet: -1_500,
            deltaFatigue: 2,
          },
        },
        {
          id: 'send_signed_shirt',
          label: 'Send a signed kit & rest at home',
          hint: 'Preserves energy (+Fitness, +1 Rep)',
          outcomeMessage: 'You sent a signed jersey while prioritizing recovery ahead of training.',
          effects: { deltaReputation: 1, deltaFitness: 2 },
        },
      ],
    }),
  },
  {
    id: 'fin_football_gala_invite',
    category: 'personal_finance',
    severity: 'minor',
    sentiment: 'neutral',
    cooldownDays: 18,
    isEligible: (ctx) => ctx.economy.reputation >= 28 || ctx.trophiesCount > 0,
    weight: () => 12,
    build: (ctx) => ({
      title: 'Regional Football Awards Evening Invite',
      description: `League organizers invited you to a mid-season football showcase dinner alongside prominent ${ctx.contract?.leagueName ?? 'league'} figures.`,
      involvedClubName: ctx.club?.name,
      involvedPersonName: 'League Players Association',
      choices: [
        {
          id: 'network_gala',
          label: 'Attend and network briefly',
          hint: '+2 Reputation, +2 Morale, +3 Fatigue',
          outcomeMessage: 'You made sharp media impressions without staying out late.',
          effects: { deltaReputation: 2, deltaMorale: 2, deltaFatigue: 3 },
        },
        {
          id: 'skip_for_rest',
          label: 'Decline politely to stay fresh',
          hint: '+2 Trust, +3 Fitness',
          outcomeMessage: 'Your manager appreciated your discipline ahead of match prep.',
          effects: { deltaTrust: 2, deltaFitness: 3 },
        },
      ],
    }),
  },
  {
    id: 'fin_advisor_market_note',
    category: 'personal_finance',
    severity: 'minor',
    sentiment: 'neutral',
    cooldownDays: 16,
    isEligible: (ctx) => ctx.economy.walletBalance >= 12_000,
    weight: () => 11,
    build: () => ({
      title: 'Wealth Advisor Portfolio Briefing',
      description:
        'Your financial advisor updated weekly market valuations across simulated sports, tech, and hospitality equities inside your Finance Hub.',
      involvedPersonName: 'Personal Wealth Advisor',
    }),
  },

  // -------------------- FREE AGENT SPECIFIC EVENTS --------------------
  {
    id: 'fa_showcase_feedback',
    category: 'transfer_contract',
    severity: 'notable',
    sentiment: 'neutral',
    cooldownDays: 6,
    isEligible: (ctx) => ctx.economy.isFreeAgent,
    weight: () => 26,
    build: (ctx) => ({
      title: 'Free Agent Trial & Scouting Report',
      description: `Independent fitness coaches clocked high sharpness in your private drills. ${
        ctx.transferOffers.length > 0
          ? `${ctx.transferOffers.length} club offer(s) await your review in the Club Hub.`
          : 'Stay sharp in daily drills to catch club scouts’ attention.'
      }`,
      involvedPersonName: 'Marco Bellini (Agent)',
      speakerRole: 'agent',
    }),
  },

  // -------------------- INTERACTIVE POP-UP SCENARIOS --------------------
  {
    id: 'mat_manager_poor_form_talk',
    category: 'match',
    severity: 'major',
    sentiment: 'negative',
    cooldownDays: 9,
    speakerRole: 'manager',
    isEligible: (ctx) => {
      if (!ctx.club || ctx.careerStats.appearances < 1) return false;
      const last = ctx.recentMatches[0];
      if (!last) return false;
      const avg = ctx.careerStats.averageRating;
      return last.rating < 6.4 || (avg !== null && avg > 0 && avg < 6.4);
    },
    weight: () => 42,
    build: (ctx) => {
      const avgText =
        ctx.careerStats.averageRating !== null
          ? `avg ${ctx.careerStats.averageRating.toFixed(1)}`
          : 'recent form';
      return {
        title: 'One-on-One With the Manager',
        description: `The ${ctx.club?.shortName ?? 'club'} manager pulls you aside after recent disappointing performances (${ctx.recentMatches[0] ? `last rating ${ctx.recentMatches[0].rating.toFixed(1)}` : avgText}). He wants to hear where your head is at before picking the next XI.`,
      involvedClubId: ctx.club?.id,
      involvedClubName: ctx.club?.name,
      involvedPersonName: `${ctx.club?.shortName ?? 'First Team'} Manager`,
      speakerRole: 'manager',
      choices: [
        {
          id: 'promise_improve',
          label: 'Promise to improve',
          hint: 'Own the dip and commit to sharper displays (+Trust, +Morale)',
          outcomeMessage:
            'The manager nodded firmly, pleased with your accountability and hunger to bounce back.',
          effects: { deltaTrust: 4, deltaMorale: 2, attributeFocusProgress: 6 },
        },
        {
          id: 'defend_performances',
          label: 'Defend your performances',
          hint: 'Stand by your work rate (-Trust, +Confidence, +Reputation)',
          outcomeMessage:
            'The manager pushed back on your assessment, though he respected your self-belief.',
          effects: { deltaTrust: -2, deltaMorale: 3, deltaReputation: 1 },
        },
        {
          id: 'ask_playing_time',
          label: 'Ask for more playing time',
          hint: 'Argue you need rhythm on the pitch (Trust depends on form)',
          outcomeMessage:
            ctx.economy.managerTrust >= 50
              ? 'The boss agreed a consistent run could spark your rhythm and kept you in contention.'
              : 'The boss warned you that extra minutes must be earned through sharper displays first.',
          effects: {
            deltaTrust: ctx.economy.managerTrust >= 50 ? 2 : -3,
            deltaMorale: ctx.economy.managerTrust >= 50 ? 3 : -1,
            attributeFocusProgress: 8,
          },
        },
      ],
      };
    },
  },
  {
    id: 'trn_teammate_approach',
    category: 'training',
    severity: 'notable',
    sentiment: 'neutral',
    cooldownDays: 7,
    speakerRole: 'teammate',
    isEligible: (ctx) => Boolean(ctx.club && ctx.teammates.length > 0),
    weight: (ctx) => (ctx.development.sessionsCompleted >= 1 ? 30 : 20),
    build: (ctx, variantIdx) => {
      const mate =
        ctx.teammates.length > 0
          ? ctx.teammates[variantIdx % ctx.teammates.length]
          : ctx.captainRecord;
      const mateName = mate?.fullName ?? ctx.captainName;
      return {
        title: `Post-Training Chat With ${mateName}`,
        description: `${mateName} jogs over as the squad walks off the grass at ${ctx.club?.name ?? 'the training complex'}, asking how you felt about today's tempo and working together in upcoming fixtures.`,
        involvedClubId: ctx.club?.id,
        involvedClubName: ctx.club?.name,
        involvedPersonName: `${mateName}${mate ? ` (${mate.primaryPosition})` : ''}`,
        speakerRole: 'teammate',
        teammatePortrait: buildPortraitForPlayer(mate),
        choices: [
          {
            id: 'encourage',
            label: 'Encourage them',
            hint: 'Build dressing-room unity (+Teammate Rel, +Morale)',
            outcomeMessage: `${mateName} smiled and tapped your shoulder — your backing boosted their confidence.`,
            effects: { deltaTeammateRel: 5, deltaMorale: 3 },
          },
          {
            id: 'challenge',
            label: 'Challenge them to improve',
            hint: 'Push standards higher (+Trust, +Training Focus, +Rel)',
            outcomeMessage: `${mateName} welcomed the competitive edge and agreed to push harder with you in drills.`,
            effects: { deltaTeammateRel: 2, deltaTrust: 2, attributeFocusProgress: 10 },
          },
          {
            id: 'friendly',
            label: 'Have a friendly conversation',
            hint: 'Keep spirits relaxed (+Teammate Rel, -Fatigue)',
            outcomeMessage: `You shared a relaxed laugh with ${mateName} heading into the locker room, easing match-week tension.`,
            effects: { deltaTeammateRel: 4, deltaMorale: 2, deltaFatigue: -2 },
          },
        ],
      };
    },
  },
  {
    id: 'club_playing_time_issue',
    category: 'club',
    severity: 'major',
    sentiment: 'negative',
    cooldownDays: 14,
    speakerRole: 'manager',
    isEligible: (ctx) => {
      if (!ctx.club || ctx.economy.isFreeAgent) return false;
      const benchMatches = ctx.recentMatches.slice(0, 4).filter((m) => m.minutesPlayed < 60).length;
      return (
        benchMatches >= 2 ||
        ctx.squadRole === 'Development Prospect' ||
        ctx.squadRole === 'Squad Player' ||
        (ctx.careerStats.appearances >= 2 && ctx.economy.managerTrust < 52)
      );
    },
    weight: () => 28,
    build: (ctx) => ({
      title: 'Playing-Time Concerns',
      description: `You haven't locked down regular starts at ${ctx.club?.name ?? 'your club'} (${ctx.squadRole ?? 'Squad Role'}). With matches flying by, it's time to decide how to handle your standing in the pecking order.`,
      involvedClubId: ctx.club?.id,
      involvedClubName: ctx.club?.name,
      involvedPersonName: `${ctx.club?.shortName ?? 'First Team'} Manager`,
      speakerRole: 'manager',
      choices: [
        {
          id: 'ask_role',
          label: 'Ask the manager about your role',
          hint: 'Seek clarity on earning starts (+Trust if steady, +Morale)',
          outcomeMessage:
            'The manager laid out clear tactical targets for you to break into the starting XI.',
          effects: { deltaTrust: 2, deltaMorale: 2 },
        },
        {
          id: 'work_hard',
          label: 'Continue working hard',
          hint: 'Let your training output speak (+Trust, +Rel, +Training Focus)',
          outcomeMessage:
            'You kept your head down and led the intensity in drills, earning quiet admiration from the coaching staff.',
          effects: { deltaTrust: 4, deltaTeammateRel: 2, attributeFocusProgress: 12 },
        },
        {
          id: 'request_transfer',
          label: 'Request a transfer discussion',
          hint: 'Open the door to moves (-Trust, Transfer Listed, +Club Interest)',
          outcomeMessage:
            'You told the club you need regular football. The board noted your request and rival clubs were alerted to your availability.',
          effects: {
            deltaTrust: -4,
            deltaMorale: -1,
            boostTransferInterest: true,
            requestTransferListing: true,
          },
        },
      ],
    }),
  },
  {
    id: 'mat_derby_victory_reaction',
    category: 'match',
    severity: 'major',
    sentiment: 'positive',
    cooldownDays: 6,
    speakerRole: 'media',
    reactiveOnly: true,
    isEligible: (ctx) => Boolean(ctx.club && ctx.lastMatchWasDerbyWin),
    weight: () => 95,
    build: (ctx) => {
      const derby = ctx.lastMatchWasDerbyWin!;
      return {
        title: `${derby.derbyName} Victory — Mixed Zone Reaction`,
        description: `${ctx.club?.name ?? 'Your club'} just defeated bitter rivals ${derby.opponentName} (${derby.scoreline}) in the ${derby.derbyName}! Microphones crowd around you in the tunnel as fans roar in the background.`,
        involvedClubId: ctx.club?.id,
        involvedClubName: ctx.club?.name,
        involvedPersonName: `${derby.derbyName} Post-Match Press`,
        speakerRole: 'media',
        choices: [
          {
            id: 'celebrate_pro',
            label: 'Celebrate professionally',
            hint: 'Composed leadership (+Trust, +Reputation, +Morale)',
            outcomeMessage:
              'Pundits and your manager praised your classy, composed reaction after an emotional derby win.',
            effects: { deltaTrust: 4, deltaReputation: 3, deltaMorale: 3 },
          },
          {
            id: 'praise_teammates',
            label: 'Praise your teammates',
            hint: 'Share the derby spotlight (+Teammate Rel, +Trust, +Morale)',
            outcomeMessage:
              'The dressing room erupted when your interview aired — teammates loved you putting the squad first.',
            effects: { deltaTeammateRel: 6, deltaTrust: 2, deltaMorale: 3 },
          },
          {
            id: 'confident_statement',
            label: 'Make a confident statement',
            hint: 'Headline-grabbing swagger (+Reputation, +Morale, -1 Trust)',
            outcomeMessage:
              'Supporters adored your bold derby declaration and social feeds lit up with your quote all night.',
            effects: { deltaReputation: 5, deltaMorale: 4, deltaTrust: -1 },
          },
        ],
      };
    },
  },
  {
    id: 'pre_major_fixture_briefing',
    category: 'match',
    severity: 'major',
    sentiment: 'neutral',
    cooldownDays: 7,
    speakerRole: 'manager',
    reactiveOnly: true,
    isEligible: (ctx) =>
      Boolean(
        ctx.club &&
          ctx.upcomingMatchInfo &&
          (ctx.upcomingMatchInfo.isDerby || ctx.upcomingMatchInfo.isImportant)
      ),
    weight: () => 85,
    build: (ctx) => {
      const up = ctx.upcomingMatchInfo!;
      const headline = up.isDerby
        ? `${up.derbyName ?? 'Derby Day'} — Manager's Pre-Match Call`
        : `Big Match Briefing vs ${up.opponentName}`;
      return {
        title: headline,
        description: up.isDerby
          ? `Kickoff against fierce rivals ${up.opponentName} in the ${up.derbyName ?? 'derby'} is hours away. The manager gathers the dressing room and looks straight at you before finalizing the matchday mentality.`
          : `${up.opponentName} represent a major test for ${ctx.club?.name ?? 'your club'} today. The coaching staff check in with you in the tunnel ahead of kickoff.`,
        involvedClubId: up.opponentClubId,
        involvedClubName: up.opponentName,
        involvedPersonName: `${ctx.club?.shortName ?? 'First Team'} Manager`,
        speakerRole: 'manager',
        choices: [
          {
            id: 'lock_in',
            label: 'Lock in tactically',
            hint: 'Commit to the gameplan (+Trust, +Morale, +Focus)',
            outcomeMessage:
              'You reviewed every tactical trigger with the manager, earning strong backing ahead of kickoff.',
            effects: { deltaTrust: 3, deltaMorale: 2, attributeFocusProgress: 6 },
          },
          {
            id: 'rally_squad',
            label: 'Rally the dressing room',
            hint: 'Fire up your teammates (+Teammate Rel, +Morale)',
            outcomeMessage:
              'Your vocal energy lifted the entire dressing room right before walking out to the pitch.',
            effects: { deltaTeammateRel: 4, deltaMorale: 3 },
          },
          {
            id: 'stay_calm',
            label: 'Keep calm and conserve energy',
            hint: 'Stay fresh for 90 minutes (+Fitness, -Fatigue, +Trust)',
            outcomeMessage:
              'You stayed ice-cool in the dressing room, keeping your legs light and sharp for kickoff.',
            effects: { deltaFitness: 1, deltaFatigue: -2, deltaTrust: 1 },
          },
        ],
      };
    },
  },
  {
    id: 'trf_offer_arrived_popup',
    category: 'transfer_contract',
    severity: 'major',
    sentiment: 'positive',
    cooldownDays: 10,
    speakerRole: 'agent',
    reactiveOnly: true,
    isEligible: (ctx) => Boolean(ctx.newTransferOffer || ctx.transferOffers.some((o) => o.status === 'pending')),
    weight: () => 90,
    build: (ctx) => {
      const offerClubName =
        ctx.newTransferOffer?.clubName ??
        ctx.transferOffers.find((o) => o.status === 'pending')?.clubName ??
        'a rival club';
      const offerClubId =
        ctx.newTransferOffer?.clubId ??
        ctx.transferOffers.find((o) => o.status === 'pending')?.clubId;
      const weekly =
        ctx.newTransferOffer?.weeklySalary ??
        ctx.transferOffers.find((o) => o.status === 'pending')?.proposedWeeklySalary ??
        0;
      return {
        title: `Transfer Offer Arrived From ${offerClubName}`,
        description: `Your agent Marco Bellini calls with concrete news: ${offerClubName} have tabled an official contract offer${weekly > 0 ? ` worth ${formatEuroCurrency(weekly)}/wk` : ''}. You can inspect full terms anytime in the Club Hub.`,
        involvedClubId: offerClubId,
        involvedClubName: offerClubName,
        involvedPersonName: 'Marco Bellini (Agent)',
        speakerRole: 'agent',
        choices: [
          {
            id: 'review_terms',
            label: 'Ask your agent to review the terms',
            hint: 'Keep options open calmly (+Morale, +Reputation)',
            outcomeMessage:
              'Marco agreed to break down the salary, role, and contract length so you can decide in the Club Hub.',
            effects: { deltaMorale: 2, deltaReputation: 1 },
          },
          {
            id: 'reaffirm_club',
            label: 'Stay focused on your current club',
            hint: 'Show loyalty for now (+Trust, +Teammate Rel)',
            outcomeMessage:
              'Word reached the training ground that your head remains firmly with the squad.',
            effects: { deltaTrust: 3, deltaTeammateRel: 2 },
          },
          {
            id: 'encourage_interest',
            label: 'Encourage further club interest',
            hint: 'Signal ambition in the market (+Reputation, +Offers, -Trust)',
            outcomeMessage:
              'Your camp signalled openness to the right move, prompting scouts to keep close tabs on you.',
            effects: { deltaReputation: 2, boostTransferInterest: true, deltaTrust: -2 },
          },
        ],
      };
    },
  },
  // -------------------- INTERCONNECTED LIFE, RELATIONSHIPS & MEDIA POP-UPS --------------------
  {
    id: 'life_parents_congrats',
    category: 'personal_finance',
    severity: 'minor',
    sentiment: 'positive',
    cooldownDays: 22,
    isEligible: (ctx) =>
      Boolean(ctx.lifeSummary?.parentName) &&
      ctx.recentMatches.length > 0 &&
      (ctx.recentMatches[0]?.rating ?? 0) >= 7.2,
    weight: () => 26,
    build: (ctx) => {
      const parentName = ctx.lifeSummary?.parentName ?? 'Family';
      const last = ctx.recentMatches[0];
      return {
        title: `Proud Message From ${parentName}`,
        description: `${parentName} called after watching your ${last?.rating.toFixed(1) ?? 'strong'} display against ${last?.opponentName ?? 'the opposition'}. "We couldn't be prouder of how composed you looked out there — come by for dinner when the schedule allows."`,
        involvedPersonName: parentName,
        speakerRole: 'sponsor',
        choices: [
          {
            id: 'host_dinner',
            label: 'Invite the family for dinner this week',
            hint: 'Deepen family bond (+Family Rel, +Morale)',
            outcomeMessage: 'A warm evening with family grounded you away from the matchday spotlight.',
            effects: { deltaFamilyRel: 7, deltaMorale: 5, deltaFatigue: -2 },
          },
          {
            id: 'long_call',
            label: 'Catch up over a long phone call',
            hint: 'Stay connected while protecting recovery (+Family Rel, +Fitness)',
            outcomeMessage: `${parentName} understood the tight fixture schedule and cheered you on for the next match.`,
            effects: { deltaFamilyRel: 4, deltaMorale: 3 },
          },
        ],
      };
    },
  },
  {
    id: 'life_teammate_team_dinner',
    category: 'club',
    severity: 'minor',
    sentiment: 'positive',
    cooldownDays: 18,
    isEligible: (ctx) => Boolean(ctx.club && ctx.captainRecord),
    weight: () => 24,
    build: (ctx) => ({
      title: `${ctx.captainName} Organises Squad Dinner`,
      description: `${ctx.captainName} invited the first-team group to a quiet team dinner in town to sharpen dressing-room chemistry ahead of the upcoming fixtures.`,
      involvedPersonName: ctx.captainName,
      speakerRole: 'teammate',
      teammatePortrait: buildPortraitForPlayer(ctx.captainRecord),
      choices: [
        {
          id: 'attend_dinner',
          label: 'Join the squad and pick up part of the tab',
          hint: 'Strong dressing-room bond (+Teammate Rel, +Morale, -€600)',
          outcomeMessage: 'Teammates appreciated the gesture and the evening lifted dressing-room unity.',
          effects: { deltaTeammateRel: 6, deltaMorale: 4, deltaWallet: -600, deltaFatigue: 2 },
        },
        {
          id: 'attend_early_night',
          label: 'Attend for an hour then head home to recover',
          hint: 'Balanced professionalism (+Teammate Rel, +Manager Rel)',
          outcomeMessage: 'You shared a great laugh with the squad and still got a full night of recovery.',
          effects: { deltaTeammateRel: 4, deltaManagerRel: 2, deltaMorale: 2 },
        },
      ],
    }),
  },
  {
    id: 'life_partner_evening',
    category: 'personal_finance',
    severity: 'minor',
    sentiment: 'positive',
    cooldownDays: 16,
    isEligible: (ctx) => Boolean(ctx.lifeSummary?.hasPartner && ctx.lifeSummary?.partnerName),
    weight: () => 25,
    build: (ctx) => {
      const partnerName = ctx.lifeSummary?.partnerName ?? 'Your Partner';
      return {
        title: `Evening Plans With ${partnerName}`,
        description: `${partnerName} texted to ask if you have a quiet evening free away from football this week for dinner together.`,
        involvedPersonName: partnerName,
        speakerRole: 'sponsor',
        choices: [
          {
            id: 'date_night',
            label: 'Make time for a proper evening together',
            hint: 'Strengthens romance (+Partner Rel, +Morale)',
            outcomeMessage: `${partnerName} loved having your undivided attention away from match talk.`,
            effects: { deltaPartnerRel: 7, deltaMorale: 5, deltaWallet: -400 },
          },
          {
            id: 'reschedule_politely',
            label: 'Explain recovery schedule and plan for next week',
            hint: 'Protects fitness (+Fitness, small partner dip)',
            outcomeMessage: `${partnerName} appreciated your honesty, though hoped you won't leave it too long.`,
            effects: { deltaPartnerRel: -2, deltaFitness: 2, deltaManagerRel: 1 },
          },
        ],
      };
    },
  },
  {
    id: 'life_agent_strategy_call',
    category: 'transfer_contract',
    severity: 'notable',
    sentiment: 'neutral',
    cooldownDays: 24,
    isEligible: (ctx) => Boolean(ctx.club && ctx.careerStats.appearances >= 2),
    weight: () => 20,
    build: (ctx) => ({
      title: 'Agent Strategy Briefing',
      description: `Your agent Marco Bellini checked in with a market briefing on your growing profile (Rep ${ctx.lifeSummary?.reputation ?? ctx.economy.reputation}/100) and asked how aggressively you want him sounding out clubs and sponsors.`,
      involvedPersonName: 'Marco Bellini (Agent)',
      speakerRole: 'agent',
      choices: [
        {
          id: 'align_quiet',
          label: 'Keep negotiations quiet and build leverage through form',
          hint: 'Professional approach (+Agent Rel, +Manager Rel)',
          outcomeMessage: 'Marco respected your long-term mindset and focused quietly on commercial outreach.',
          effects: { deltaAgentRel: 5, deltaManagerRel: 2, deltaMediaRel: 1 },
        },
        {
          id: 'push_visibility',
          label: 'Push media profile and gauge external interest',
          hint: 'Raises market noise (+Popularity, +Offers, -Manager Rel)',
          outcomeMessage: 'Your name surfaced across football columns, drawing scout checks and raised eyebrows at the club.',
          effects: { deltaAgentRel: 3, deltaPopularity: 4, boostTransferInterest: true, deltaManagerRel: -2 },
        },
      ],
    }),
  },
  {
    id: 'life_journalist_interview_request',
    category: 'club',
    severity: 'notable',
    sentiment: 'neutral',
    cooldownDays: 20,
    isEligible: (ctx) => ctx.careerStats.appearances >= 2 && (ctx.lifeSummary?.reputation ?? 20) >= 22,
    weight: () => 22,
    build: (ctx) => ({
      title: 'Journalist Requests Feature Interview',
      description: `A respected football correspondent reached out to ${ctx.club?.name ?? 'your press officer'} requesting a sit-down Q&A about your season progress and ambitions.`,
      involvedPersonName: 'Football Press Desk',
      speakerRole: 'media',
      choices: [
        {
          id: 'accept_interview',
          label: 'Accept and step into the press room',
          hint: 'Opens an interactive Press Conference (+Media Rel, +Popularity)',
          outcomeMessage: 'You agreed to sit down with the journalist — the press room session is ready.',
          effects: { deltaMediaRel: 4, deltaPopularity: 3, triggerPressConference: true },
        },
        {
          id: 'decline_politely',
          label: 'Decline politely to focus on training',
          hint: 'No distraction (+Manager Rel, small Media dip)',
          outcomeMessage: 'The coaching staff appreciated your focus on the pitch; the press moved on to another story.',
          effects: { deltaManagerRel: 3, deltaMediaRel: -2 },
        },
      ],
    }),
  },
  {
    id: 'life_national_squad_watch',
    category: 'club',
    severity: 'notable',
    sentiment: 'positive',
    cooldownDays: 28,
    isEligible: (ctx) => Boolean(ctx.lifeSummary?.nationalTeamName) && ctx.careerStats.appearances >= 3,
    weight: (ctx) => (ctx.lifeSummary?.isCalledUp ? 22 : 16),
    build: (ctx) => {
      const nt = ctx.lifeSummary?.nationalTeamName ?? 'National Team';
      return {
        title: `${nt} Scouts Watching From The Stands`,
        description: ctx.lifeSummary?.isCalledUp
          ? `Assistants from the ${nt} coaching staff confirmed they are monitoring your sharp club form ahead of the next international camp.`
          : `Reports indicate ${nt} scouts attended recent matches to assess your consistency and club playing time for future selection.`,
        involvedPersonName: `${nt} Scouting Desk`,
        speakerRole: 'media',
        choices: [
          {
            id: 'stay_humble_nt',
            label: 'Say representing your country is earned on the pitch',
            hint: 'Respected response (+Media Rel, +Reputation, +Manager Rel)',
            outcomeMessage: 'Both club and international staff praised your grounded mentality.',
            effects: { deltaMediaRel: 3, deltaReputation: 2, deltaManagerRel: 2, deltaMorale: 3 },
          },
          {
            id: 'extra_sharpness',
            label: 'Put in extra tactical video work this week',
            hint: 'Boosts development focus (+Training Focus, +Morale)',
            outcomeMessage: 'You reviewed international opposition clips and sharpened your positioning.',
            effects: { attributeFocusProgress: 12, deltaMorale: 3, deltaFatigue: 2 },
          },
        ],
      };
    },
  },
  {
    id: 'life_manager_streak_praise',
    category: 'match',
    severity: 'notable',
    sentiment: 'positive',
    cooldownDays: 24,
    isEligible: (ctx) =>
      Boolean(ctx.club) &&
      ctx.recentMatches.length >= 2 &&
      ctx.recentMatches.slice(0, 2).every((m) => m.rating >= 7.4),
    weight: () => 25,
    build: (ctx) => ({
      title: 'Manager Pulls You Aside After Strong Run',
      description: `After back-to-back standout performances for ${ctx.club?.name ?? 'the club'}, the manager praised your tactical discipline and work rate in front of the coaching staff.`,
      involvedPersonName: `${ctx.club?.name ?? 'Club'} Manager`,
      speakerRole: 'manager',
      choices: [
        {
          id: 'credit_teammates',
          label: 'Credit the manager and teammates for the service',
          hint: 'Builds dressing-room & manager harmony (+Manager Rel, +Trust, +Teammate Rel)',
          outcomeMessage: 'Your team-first answer won genuine respect from both the manager and senior leaders.',
          effects: { deltaManagerRel: 6, deltaTrust: 4, deltaTeammateRel: 4, deltaMorale: 4 },
        },
        {
          id: 'ask_more_responsibility',
          label: 'Ask for even greater tactical responsibility',
          hint: 'Ambitious mindset (+Manager Rel, +Reputation)',
          outcomeMessage: 'The manager nodded approvingly — your hunger to lead matches has been noted.',
          effects: { deltaManagerRel: 4, deltaTrust: 3, deltaReputation: 2, deltaMorale: 3 },
        },
      ],
    }),
  },
];

// ============================================================================
// DAILY & REACTIVE EVENT GENERATION + CHOICE RESOLUTION
// ============================================================================

function pickWeightedTemplate(
  eligible: CareerEventTemplate[],
  ctx: CareerEventContext,
  salt: string
): CareerEventTemplate | null {
  if (eligible.length === 0) return null;
  const weights = eligible.map((t) => Math.max(1, t.weight(ctx)));
  const total = weights.reduce((s, w) => s + w, 0);
  const unit = (hashSeed(`${ctx.careerId}:${ctx.absoluteDay}:${salt}`) % 10_000) / 10_000;
  let roll = unit * total;
  for (let i = 0; i < eligible.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return eligible[i];
  }
  return eligible[eligible.length - 1];
}

function inferSpeakerRole(
  tpl: CareerEventTemplate,
  personName?: string
): CareerEventSpeakerRole {
  if (tpl.speakerRole) return tpl.speakerRole;
  const p = (personName ?? '').toLowerCase();
  if (p.includes('agent') || p.includes('bellini')) return 'agent';
  if (p.includes('manager') || p.includes('boss')) return 'manager';
  if (p.includes('physio') || p.includes('medical') || p.includes('sports science')) return 'medical';
  if (p.includes('board') || p.includes('director')) return 'board';
  if (p.includes('media') || p.includes('press') || p.includes('pundit') || p.includes('supporter')) return 'media';
  if (p.includes('sponsor') || p.includes('advisor') || p.includes('brand') || p.includes('wealth')) return 'sponsor';
  if (p.includes('coach') || p.includes('analyst')) return 'coach';
  if (tpl.category === 'training' || tpl.category === 'position_specific') return 'coach';
  if (tpl.category === 'transfer_contract') return 'agent';
  if (tpl.category === 'personal_finance') return 'sponsor';
  return 'teammate';
}

function buildEventFromTemplate(
  tpl: CareerEventTemplate,
  ctx: CareerEventContext,
  slotIndex: number,
  triggerSource: CareerEventTriggerSource
): CareerDynamicEvent {
  const variantIdx = hashSeed(`${tpl.id}:${ctx.careerId}:${ctx.absoluteDay}:${slotIndex}`);
  const built = tpl.build(ctx, variantIdx);
  const speakerRole = built.speakerRole ?? inferSpeakerRole(tpl, built.involvedPersonName);
  let teammatePortrait = built.teammatePortrait;
  if (!teammatePortrait && speakerRole === 'teammate') {
    const person = (built.involvedPersonName ?? '').toLowerCase();
    const matchedMate =
      ctx.teammates.find((t) => person.includes(t.fullName.toLowerCase())) ??
      ctx.captainRecord ??
      ctx.competitorRecord;
    teammatePortrait = buildPortraitForPlayer(matchedMate);
  }
  const involvedClubId =
    built.involvedClubId ??
    (built.involvedClubName && ctx.club && built.involvedClubName === ctx.club.name
      ? ctx.club.id
      : ctx.club?.id);

  return {
    id: `evt-${tpl.id}-w${ctx.weekNumber}d${ctx.dayIndex}-${ctx.nowMs.toString(36)}-${slotIndex}`,
    templateId: tpl.id,
    category: tpl.category,
    severity: tpl.severity,
    sentiment: tpl.sentiment,
    title: built.title,
    description: built.description,
    dateLabel: ctx.dateLabel,
    weekNumber: ctx.weekNumber,
    dayIndex: ctx.dayIndex,
    absoluteDay: ctx.absoluteDay,
    involvedClubId,
    involvedClubName: built.involvedClubName ?? ctx.club?.name,
    involvedPersonName: built.involvedPersonName,
    speakerRole,
    triggerSource,
    teammatePortrait,
    choices: built.choices,
    selectedChoiceId: null,
    resolvedSummary: null,
    appliedEffects: [],
    read: false,
    popupDismissed: false,
    createdAt: new Date(ctx.nowMs).toISOString(),
  };
}

/**
 * Processes daily Dynamic Career Events for a calendar day step.
 * Preserves natural pop-up pacing: ~44% quiet days, ~49% single contextual event,
 * ~7% occasional 2-event day (queued cleanly one at a time). Enforces cooldowns & anti-repetition.
 */
export function generateDailyCareerEvents(ctx: CareerEventContext): {
  eventsState: PlayerCareerEventsState;
  newEvents: CareerDynamicEvent[];
} {
  const state = normalizeCareerEventsState(ctx.eventsState);
  const paceSeed =
    hashSeed(
      `pace:${ctx.careerId}:${ctx.weekNumber}:${ctx.dayIndex}:${ctx.careerStats.appearances}:${state.totalEventsGenerated}`
    ) % 100;

  let targetCount = 1;
  if (paceSeed < 44) targetCount = 0;
  else if (paceSeed >= 93) targetCount = 2;

  if (targetCount === 0) {
    return { eventsState: state, newEvents: [] };
  }

  let workingCooldowns = { ...state.templateCooldowns };
  let workingRecent = [...state.recentTemplateIds];
  const created: CareerDynamicEvent[] = [];

  for (let slot = 0; slot < targetCount; slot++) {
    const eligible = EVENT_TEMPLATES.filter((tpl) => {
      if (tpl.reactiveOnly) return false;
      // Never repeat same day
      if (created.some((c) => c.templateId === tpl.id)) return false;
      // On 2-event days, keep at least one minor everyday beat and avoid two major events
      if (slot > 0 && tpl.severity === 'major') return false;
      if (slot > 0 && created[0]?.category === tpl.category) return false;
      // Anti-repetition recent list
      if (workingRecent.slice(0, 5).includes(tpl.id)) return false;
      // Cooldown check
      const lastDay = workingCooldowns[tpl.id];
      if (lastDay !== undefined && ctx.absoluteDay - lastDay < tpl.cooldownDays) {
        return false;
      }
      return tpl.isEligible(ctx);
    });

    const picked = pickWeightedTemplate(eligible, ctx, `slot-${slot}`);
    if (!picked) break;

    const triggerSource: CareerEventTriggerSource =
      picked.category === 'transfer_contract' &&
      (picked.id.includes('expir') || picked.id.includes('renewal'))
        ? 'contract_expiry'
        : 'calendar_day';
    const event = buildEventFromTemplate(picked, ctx, slot, triggerSource);
    created.push(event);
    workingCooldowns[picked.id] = ctx.absoluteDay;
    workingRecent = [picked.id, ...workingRecent].slice(0, 20);
  }

  if (created.length === 0) {
    return { eventsState: state, newEvents: [] };
  }

  const nextEvents = [...created, ...state.events].slice(0, 120);
  return {
    newEvents: created,
    eventsState: {
      ...state,
      events: nextEvents,
      unreadCount: nextEvents.filter((e) => !e.read).length,
      templateCooldowns: workingCooldowns,
      recentTemplateIds: workingRecent,
      totalEventsGenerated: state.totalEventsGenerated + created.length,
    },
  };
}

/**
 * Generates contextual reactive Career Event pop-ups at natural moments:
 * - pre_match (before derby or important fixture)
 * - post_match (after match completion, with guaranteed derby win reaction when applicable)
 * - post_training (after training ground drills, including teammate interactions)
 * - transfer_offer (when a concrete transfer offer arrives)
 */
export function generateReactiveCareerEvent(
  ctx: CareerEventContext,
  trigger: 'post_match' | 'post_training' | 'pre_match' | 'transfer_offer'
): {
  eventsState: PlayerCareerEventsState;
  newEvent: CareerDynamicEvent | null;
} {
  const state = normalizeCareerEventsState(ctx.eventsState);

  if (trigger === 'pre_match') {
    const tpl = EVENT_TEMPLATES.find((t) => t.id === 'pre_major_fixture_briefing');
    if (!tpl || !tpl.isEligible(ctx)) {
      return { eventsState: state, newEvent: null };
    }
    const lastDay = state.templateCooldowns[tpl.id];
    if (lastDay !== undefined && ctx.absoluteDay - lastDay < tpl.cooldownDays) {
      return { eventsState: state, newEvent: null };
    }
    // Always surface for a derby; ~55% for other top/important fixtures
    if (!ctx.upcomingMatchInfo?.isDerby) {
      const gate = hashSeed(`react:pre_match:${ctx.careerId}:${ctx.absoluteDay}`) % 100;
      if (gate >= 55) return { eventsState: state, newEvent: null };
    }
    const evt = buildEventFromTemplate(tpl, ctx, 7, 'pre_match');
    const nextEvents = [evt, ...state.events].slice(0, 120);
    return {
      newEvent: evt,
      eventsState: {
        ...state,
        events: nextEvents,
        unreadCount: nextEvents.filter((e) => !e.read).length,
        templateCooldowns: { ...state.templateCooldowns, [tpl.id]: ctx.absoluteDay },
        recentTemplateIds: [tpl.id, ...state.recentTemplateIds].slice(0, 20),
        totalEventsGenerated: state.totalEventsGenerated + 1,
      },
    };
  }

  if (trigger === 'transfer_offer') {
    const tpl = EVENT_TEMPLATES.find((t) => t.id === 'trf_offer_arrived_popup');
    if (!tpl || !tpl.isEligible(ctx)) {
      return { eventsState: state, newEvent: null };
    }
    const lastDay = state.templateCooldowns[tpl.id];
    if (lastDay !== undefined && ctx.absoluteDay - lastDay < tpl.cooldownDays) {
      return { eventsState: state, newEvent: null };
    }
    const evt = buildEventFromTemplate(tpl, ctx, 8, 'transfer_offer');
    const nextEvents = [evt, ...state.events].slice(0, 120);
    return {
      newEvent: evt,
      eventsState: {
        ...state,
        events: nextEvents,
        unreadCount: nextEvents.filter((e) => !e.read).length,
        templateCooldowns: { ...state.templateCooldowns, [tpl.id]: ctx.absoluteDay },
        recentTemplateIds: [tpl.id, ...state.recentTemplateIds].slice(0, 20),
        totalEventsGenerated: state.totalEventsGenerated + 1,
      },
    };
  }

  // Guaranteed derby victory reaction pop-up when club just won a derby
  if (trigger === 'post_match' && ctx.lastMatchWasDerbyWin) {
    const derbyTpl = EVENT_TEMPLATES.find((t) => t.id === 'mat_derby_victory_reaction');
    if (derbyTpl && derbyTpl.isEligible(ctx)) {
      const lastDay = state.templateCooldowns[derbyTpl.id];
      if (lastDay === undefined || ctx.absoluteDay - lastDay >= derbyTpl.cooldownDays) {
        const evt = buildEventFromTemplate(derbyTpl, ctx, 9, 'post_match');
        const nextEvents = [evt, ...state.events].slice(0, 120);
        return {
          newEvent: evt,
          eventsState: {
            ...state,
            events: nextEvents,
            unreadCount: nextEvents.filter((e) => !e.read).length,
            templateCooldowns: { ...state.templateCooldowns, [derbyTpl.id]: ctx.absoluteDay },
            recentTemplateIds: [derbyTpl.id, ...state.recentTemplateIds].slice(0, 20),
            totalEventsGenerated: state.totalEventsGenerated + 1,
          },
        };
      }
    }
  }

  const allowedCategories: CareerEventCategory[] =
    trigger === 'post_match'
      ? ['match', 'position_specific', 'transfer_contract', 'club']
      : ['training', 'position_specific'];

  const eligible = EVENT_TEMPLATES.filter((tpl) => {
    if (tpl.reactiveOnly && tpl.id !== 'mat_derby_victory_reaction') return false;
    if (!allowedCategories.includes(tpl.category)) return false;
    if (state.recentTemplateIds.slice(0, 4).includes(tpl.id)) return false;
    const lastDay = state.templateCooldowns[tpl.id];
    if (lastDay !== undefined && ctx.absoluteDay - lastDay < tpl.cooldownDays) {
      return false;
    }
    return tpl.isEligible(ctx);
  });

  // Trigger reactively ~60% after post-match or ~50% after training so it feels organic, not every click
  const gate =
    hashSeed(`react:${trigger}:${ctx.careerId}:${ctx.absoluteDay}:${ctx.careerStats.appearances}:${ctx.development.sessionsCompleted}`) %
    100;
  const threshold = trigger === 'post_match' ? 68 : 52;
  if (gate >= threshold) {
    return { eventsState: state, newEvent: null };
  }

  const picked = pickWeightedTemplate(eligible, ctx, trigger);
  if (!picked) return { eventsState: state, newEvent: null };

  const evt = buildEventFromTemplate(picked, ctx, 9, trigger);
  const nextEvents = [evt, ...state.events].slice(0, 120);
  return {
    newEvent: evt,
    eventsState: {
      ...state,
      events: nextEvents,
      unreadCount: nextEvents.filter((e) => !e.read).length,
      templateCooldowns: {
        ...state.templateCooldowns,
        [picked.id]: ctx.absoluteDay,
      },
      recentTemplateIds: [picked.id, ...state.recentTemplateIds].slice(0, 20),
      totalEventsGenerated: state.totalEventsGenerated + 1,
    },
  };
}

export function isCareerEventPendingPopup(evt: CareerDynamicEvent): boolean {
  return !evt.popupDismissed;
}

/**
 * Returns pending interactive/informational event pop-ups in FIFO chronological order
 * so multiple queued events appear cleanly one at a time without ever overlapping.
 */
export function getPendingCareerEventPopupQueue(
  rawState: PlayerCareerEventsState | undefined | null
): CareerDynamicEvent[] {
  const state = normalizeCareerEventsState(rawState);
  // state.events is stored newest-first; reverse pending items so players see older events first (FIFO)
  return state.events.filter(isCareerEventPendingPopup).reverse();
}

export function dismissCareerEventPopupInState(
  rawState: PlayerCareerEventsState | undefined | null,
  eventId: string,
  options?: { force?: boolean }
): PlayerCareerEventsState {
  const state = normalizeCareerEventsState(rawState);
  const target = state.events.find((e) => e.id === eventId);
  if (!target) return state;
  // Choice events should normally be resolved before dismissing unless force=true
  if (target.choices && target.choices.length > 0 && !target.selectedChoiceId && !options?.force) {
    return state;
  }
  if (target.popupDismissed && target.read) return state;
  const updatedEvents = state.events.map((e) =>
    e.id === eventId ? { ...e, read: true, popupDismissed: true } : e
  );
  return {
    ...state,
    events: updatedEvents,
    unreadCount: updatedEvents.filter((e) => !e.read).length,
  };
}

export function resolveCareerEventChoiceInState(params: {
  eventsState: PlayerCareerEventsState;
  eventId: string;
  choiceId: string;
}): {
  eventsState: PlayerCareerEventsState;
  event: CareerDynamicEvent | null;
  choice: CareerEventChoice | null;
  appliedLabels: string[];
} {
  const state = normalizeCareerEventsState(params.eventsState);
  const target = state.events.find((e) => e.id === params.eventId);
  if (!target || !target.choices || target.selectedChoiceId) {
    return { eventsState: state, event: null, choice: null, appliedLabels: [] };
  }
  const choice = target.choices.find((c) => c.id === params.choiceId);
  if (!choice) {
    return { eventsState: state, event: null, choice: null, appliedLabels: [] };
  }

  const ef = choice.effects;
  const appliedLabels: string[] = [];
  if (ef.deltaTrust) appliedLabels.push(`Manager Trust ${ef.deltaTrust > 0 ? `+${ef.deltaTrust}` : ef.deltaTrust}%`);
  if (ef.deltaManagerRel)
    appliedLabels.push(`Manager Rel ${ef.deltaManagerRel > 0 ? `+${ef.deltaManagerRel}` : ef.deltaManagerRel}`);
  if (ef.deltaAgentRel)
    appliedLabels.push(`Agent Rel ${ef.deltaAgentRel > 0 ? `+${ef.deltaAgentRel}` : ef.deltaAgentRel}`);
  if (ef.deltaMediaRel)
    appliedLabels.push(`Media Rel ${ef.deltaMediaRel > 0 ? `+${ef.deltaMediaRel}` : ef.deltaMediaRel}`);
  if (ef.deltaPopularity)
    appliedLabels.push(`Popularity ${ef.deltaPopularity > 0 ? `+${ef.deltaPopularity}` : ef.deltaPopularity}`);
  if (ef.deltaFamilyRel)
    appliedLabels.push(`Family Bond ${ef.deltaFamilyRel > 0 ? `+${ef.deltaFamilyRel}` : ef.deltaFamilyRel}`);
  if (ef.deltaPartnerRel)
    appliedLabels.push(`Partner Bond ${ef.deltaPartnerRel > 0 ? `+${ef.deltaPartnerRel}` : ef.deltaPartnerRel}`);
  if (ef.deltaTeammateRel)
    appliedLabels.push(`Teammate Rel ${ef.deltaTeammateRel > 0 ? `+${ef.deltaTeammateRel}` : ef.deltaTeammateRel}`);
  if (ef.deltaMorale)
    appliedLabels.push(`Morale ${ef.deltaMorale > 0 ? `+${ef.deltaMorale}` : ef.deltaMorale}`);
  if (ef.deltaReputation)
    appliedLabels.push(`Reputation ${ef.deltaReputation > 0 ? `+${ef.deltaReputation}` : ef.deltaReputation}`);
  if (ef.deltaFitness)
    appliedLabels.push(`Fitness ${ef.deltaFitness > 0 ? `+${ef.deltaFitness}` : ef.deltaFitness}%`);
  if (ef.deltaFatigue)
    appliedLabels.push(`Fatigue ${ef.deltaFatigue > 0 ? `+${ef.deltaFatigue}` : ef.deltaFatigue}%`);
  if (ef.deltaWallet)
    appliedLabels.push(
      `Wallet ${ef.deltaWallet > 0 ? `+${formatEuroCurrency(ef.deltaWallet)}` : `-${formatEuroCurrency(Math.abs(ef.deltaWallet))}`}`
    );
  if (ef.attributeFocusProgress)
    appliedLabels.push(`Training Focus +${ef.attributeFocusProgress}%`);
  if (ef.triggerPressConference) appliedLabels.push('Press Conference Scheduled');
  if (ef.requestTransferListing) appliedLabels.push('Transfer Listed');
  else if (ef.boostTransferInterest) appliedLabels.push('Transfer Interest Updated');

  const resolvedEvent: CareerDynamicEvent = {
    ...target,
    selectedChoiceId: choice.id,
    resolvedSummary: choice.outcomeMessage,
    appliedEffects: appliedLabels,
    read: true,
    popupDismissed: true,
  };

  const updatedEvents = state.events.map((e) =>
    e.id === target.id ? resolvedEvent : e
  );

  return {
    event: resolvedEvent,
    choice,
    appliedLabels,
    eventsState: {
      ...state,
      events: updatedEvents,
      unreadCount: updatedEvents.filter((e) => !e.read).length,
      teammateRelationship: clamp(state.teammateRelationship + (ef.deltaTeammateRel ?? 0), 0, 100),
      morale: clamp(state.morale + (ef.deltaMorale ?? 0), 0, 100),
      totalChoicesResolved: state.totalChoicesResolved + 1,
    },
  };
}

export function markAllCareerEventsRead(
  rawState: PlayerCareerEventsState | undefined | null
): PlayerCareerEventsState {
  const state = normalizeCareerEventsState(rawState);
  const anyUnmarked = state.events.some((e) => !e.read || !e.popupDismissed);
  if (state.unreadCount === 0 && !anyUnmarked) return state;
  return {
    ...state,
    events: state.events.map((e) =>
      e.read && e.popupDismissed ? e : { ...e, read: true, popupDismissed: true }
    ),
    unreadCount: 0,
  };
}

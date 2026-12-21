export type PressQuestionCategory =
  | 'upcoming_opponents'
  | 'current_form'
  | 'teammate_performances'
  | 'manager_relationship'
  | 'club_expectations'
  | 'transfer_rumours'
  | 'contract_situations'
  | 'derby_rivalries'
  | 'national_team_ambitions'
  | 'personal_achievements'
  | 'controversial_moments';

export type PressConferenceTrigger =
  | 'pre_derby'
  | 'post_derby'
  | 'pre_important_match'
  | 'post_important_match'
  | 'pre_cup_final'
  | 'post_trophy'
  | 'post_controversial_match'
  | 'transfer_development'
  | 'club_announcement'
  | 'career_milestone'
  | 'media_interview';

export type PressResponseTone =
  | 'professional'
  | 'confident'
  | 'humble'
  | 'defensive'
  | 'deflecting'
  | 'critical';

export interface PressResponseEffects {
  deltaMediaRel: number;
  deltaPublicPopularity: number;
  deltaReputation: number;
  deltaManagerRel: number;
  deltaManagerTrust: number;
  deltaTeammateRel: number;
  deltaMorale: number;
  deltaRivalryIntensity: number;
}

export interface PressConferenceOption {
  id: string;
  label: string;
  tone: PressResponseTone;
  previewHint: string;
  journalistReaction: string;
  headlineGenerated: string;
  memoryTag?: string;
  memorySummary?: string;
  effects: PressResponseEffects;
}

export interface PressConferenceQuestion {
  id: string;
  templateId: string;
  category: PressQuestionCategory;
  journalistName: string;
  outletName: string;
  prompt: string;
  options: PressConferenceOption[];
}

export interface PressConferenceAnswerRecord {
  questionId: string;
  templateId: string;
  category: PressQuestionCategory;
  prompt: string;
  chosenOptionId: string;
  chosenLabel: string;
  tone: PressResponseTone;
  headlineGenerated: string;
  appliedLabels: string[];
}

export interface PressConferenceSession {
  id: string;
  trigger: PressConferenceTrigger;
  title: string;
  subtitle: string;
  clubId?: string;
  clubName?: string;
  opponentName?: string;
  derbyName?: string;
  dateLabel: string;
  weekNumber: number;
  absoluteDay: number;
  questions: PressConferenceQuestion[];
  answers: PressConferenceAnswerRecord[];
  completed: boolean;
  dismissed: boolean;
  createdAt: string;
}

export interface PressConferenceHistoryEntry {
  id: string;
  trigger: PressConferenceTrigger;
  title: string;
  dateLabel: string;
  weekNumber: number;
  answers: PressConferenceAnswerRecord[];
  overallMediaDelta: number;
  overallReputationDelta: number;
}

export interface PlayerPressState {
  activeSession: PressConferenceSession | null;
  history: PressConferenceHistoryEntry[];
  recentQuestionTemplateIds: string[];
  lastPressAbsoluteDay: number;
  totalCompleted: number;
  pastNotableQuotes: Array<{
    dateLabel: string;
    tag: string;
    quote: string;
    tone: PressResponseTone;
  }>;
}

export interface PressGenerationContext {
  careerId: string;
  playerName: string;
  clubId: string | null;
  clubName: string;
  opponentName?: string | null;
  derbyName?: string | null;
  competitionName?: string | null;
  dateLabel: string;
  weekNumber: number;
  absoluteDay: number;
  lastMatchResult?: 'W' | 'D' | 'L' | null;
  lastMatchScoreline?: string | null;
  lastMatchRating?: number | null;
  lastMatchGoals?: number;
  lastMatchRedCard?: boolean;
  averageRating?: number | null;
  managerRelScore: number;
  mediaRelScore: number;
  reputation: number;
  teammateName: string;
  hasTransferOffers: boolean;
  transferOfferClubName?: string | null;
  contractExpiringSoon: boolean;
  nationalTeamName?: string | null;
  nationalTeamSupported: boolean;
  isInternationalCapped: boolean;
  trophyName?: string | null;
  recentMemories: string[];
  pressState: PlayerPressState;
  nowMs: number;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const JOURNALISTS: ReadonlyArray<{ name: string; outlet: string }> = [
  { name: 'Claire Thornton', outlet: 'Continental Football Chronicle' },
  { name: 'Marco De Santis', outlet: 'Gazzetta del Calcio' },
  { name: 'David Alcantara', outlet: 'Diario Estadio' },
  { name: 'Hannah Lindqvist', outlet: 'Matchday Broadcast Network' },
  { name: 'Tomás Ferreira', outlet: 'World Football Wire' },
  { name: 'Samir Haddad', outlet: 'Touchline Sports Desk' },
  { name: 'Lukas Weber', outlet: 'Taktik & Spiel Journal' },
  { name: 'Nadia Okafor', outlet: 'Global Pitch Daily' },
];

export function createInitialPlayerPressState(): PlayerPressState {
  return {
    activeSession: null,
    history: [],
    recentQuestionTemplateIds: [],
    lastPressAbsoluteDay: -10,
    totalCompleted: 0,
    pastNotableQuotes: [],
  };
}

export function normalizePlayerPressState(
  raw: Partial<PlayerPressState> | undefined | null
): PlayerPressState {
  if (!raw || typeof raw !== 'object') {
    return createInitialPlayerPressState();
  }
  return {
    activeSession: raw.activeSession && !raw.activeSession.dismissed ? raw.activeSession : null,
    history: Array.isArray(raw.history) ? raw.history.slice(0, 40) : [],
    recentQuestionTemplateIds: Array.isArray(raw.recentQuestionTemplateIds)
      ? raw.recentQuestionTemplateIds.slice(0, 30)
      : [],
    lastPressAbsoluteDay: typeof raw.lastPressAbsoluteDay === 'number' ? raw.lastPressAbsoluteDay : -10,
    totalCompleted: Math.max(0, Math.round(raw.totalCompleted ?? 0)),
    pastNotableQuotes: Array.isArray(raw.pastNotableQuotes)
      ? raw.pastNotableQuotes.slice(0, 20)
      : [],
  };
}

interface QuestionTemplateDef {
  id: string;
  category: PressQuestionCategory;
  triggers: readonly PressConferenceTrigger[];
  isEligible: (ctx: PressGenerationContext) => boolean;
  build: (ctx: PressGenerationContext, journalist: { name: string; outlet: string }) => PressConferenceQuestion;
}

function formatEffectsSummary(e: PressResponseEffects): string[] {
  const out: string[] = [];
  if (e.deltaMediaRel) out.push(`Media ${e.deltaMediaRel > 0 ? `+${e.deltaMediaRel}` : e.deltaMediaRel}`);
  if (e.deltaPublicPopularity)
    out.push(`Popularity ${e.deltaPublicPopularity > 0 ? `+${e.deltaPublicPopularity}` : e.deltaPublicPopularity}`);
  if (e.deltaReputation) out.push(`Reputation ${e.deltaReputation > 0 ? `+${e.deltaReputation}` : e.deltaReputation}`);
  if (e.deltaManagerRel)
    out.push(`Manager Rel ${e.deltaManagerRel > 0 ? `+${e.deltaManagerRel}` : e.deltaManagerRel}`);
  if (e.deltaManagerTrust)
    out.push(`Manager Trust ${e.deltaManagerTrust > 0 ? `+${e.deltaManagerTrust}` : e.deltaManagerTrust}%`);
  if (e.deltaTeammateRel)
    out.push(`Teammates ${e.deltaTeammateRel > 0 ? `+${e.deltaTeammateRel}` : e.deltaTeammateRel}`);
  if (e.deltaMorale) out.push(`Morale ${e.deltaMorale > 0 ? `+${e.deltaMorale}` : e.deltaMorale}`);
  if (e.deltaRivalryIntensity)
    out.push(`Rivalry Heat +${e.deltaRivalryIntensity}`);
  return out;
}

const QUESTION_TEMPLATES: readonly QuestionTemplateDef[] = [
  // 1. Derby Rivalry (Pre-Derby)
  {
    id: 'pq_pre_derby_confidence',
    category: 'derby_rivalries',
    triggers: ['pre_derby'],
    isEligible: (ctx) => Boolean(ctx.derbyName || ctx.opponentName),
    build: (ctx, j) => {
      const opp = ctx.opponentName ?? 'your rivals';
      const derby = ctx.derbyName ?? 'the derby';
      const prevBold = ctx.pressState.pastNotableQuotes.find((q) => q.tag === 'bold_derby_claim');
      const callbackPrefix = prevBold
        ? `Earlier this season you made headlines with a bold claim — heading into ${derby} against ${opp}, `
        : `Your rivals ${opp} have tested ${ctx.clubName} hard in recent meetings. Ahead of ${derby}, `;
      return {
        id: `q-${ctx.absoluteDay}-derby`,
        templateId: 'pq_pre_derby_confidence',
        category: 'derby_rivalries',
        journalistName: j.name,
        outletName: j.outlet,
        prompt: `${callbackPrefix}are you confident you can come out on top?`,
        options: [
          {
            id: 'respect_ready',
            label: "We respect them, but we're ready.",
            tone: 'professional',
            previewHint: 'Balanced professionalism (+Media, +Manager Rel, +Reputation)',
            journalistReaction: `${j.name} nods appreciatively at your measured, composed tone.`,
            headlineGenerated: `${ctx.playerName} strikes composed note ahead of ${derby}`,
            memoryTag: 'composed_derby_presser',
            memorySummary: `Handled ${derby} pre-match media calmly and respectfully.`,
            effects: {
              deltaMediaRel: 4,
              deltaPublicPopularity: 2,
              deltaReputation: 2,
              deltaManagerRel: 3,
              deltaManagerTrust: 1,
              deltaTeammateRel: 2,
              deltaMorale: 2,
              deltaRivalryIntensity: 1,
            },
          },
          {
            id: 'going_to_win',
            label: "We're going there to win.",
            tone: 'confident',
            previewHint: 'Bold derby rallying cry (+Popularity, +Rivalry Heat, +Morale)',
            journalistReaction: 'Cameras flash immediately as reporters scribble down the bold front-page quote.',
            headlineGenerated: `"We're going there to win" — ${ctx.playerName} fires up ${derby}`,
            memoryTag: 'bold_derby_claim',
            memorySummary: `Issued a bold win declaration ahead of ${derby}.`,
            effects: {
              deltaMediaRel: 2,
              deltaPublicPopularity: 5,
              deltaReputation: 2,
              deltaManagerRel: 1,
              deltaManagerTrust: 0,
              deltaTeammateRel: 2,
              deltaMorale: 4,
              deltaRivalryIntensity: 4,
            },
          },
          {
            id: 'talk_on_pitch',
            label: "I don't want to talk too much. We'll do our talking on the pitch.",
            tone: 'deflecting',
            previewHint: 'Focused steel (+Manager Rel, +Teammates, slight -Media)',
            journalistReaction: `${j.name} presses for more, but you stay laser-focused on kickoff.`,
            headlineGenerated: `${ctx.playerName} keeps cards close to chest before ${derby}`,
            memoryTag: 'focused_silence',
            memorySummary: `Refused to hand ${opp} bulletin-board material before ${derby}.`,
            effects: {
              deltaMediaRel: -1,
              deltaPublicPopularity: 1,
              deltaReputation: 1,
              deltaManagerRel: 4,
              deltaManagerTrust: 2,
              deltaTeammateRel: 3,
              deltaMorale: 2,
              deltaRivalryIntensity: 1,
            },
          },
        ],
      };
    },
  },
  // 2. Post-Poor / Controversial Performance
  {
    id: 'pq_poor_performance_accountability',
    category: 'controversial_moments',
    triggers: ['post_controversial_match', 'post_important_match', 'post_derby'],
    isEligible: (ctx) =>
      ctx.lastMatchResult === 'L' ||
      (ctx.lastMatchRating !== null && ctx.lastMatchRating !== undefined && ctx.lastMatchRating < 6.4) ||
      Boolean(ctx.lastMatchRedCard),
    build: (ctx, j) => {
      const lostBig = ctx.lastMatchResult === 'L';
      return {
        id: `q-${ctx.absoluteDay}-poor`,
        templateId: 'pq_poor_performance_accountability',
        category: 'controversial_moments',
        journalistName: j.name,
        outletName: j.outlet,
        prompt: ctx.lastMatchRedCard
          ? `Your dismissal proved costly for ${ctx.clubName} today. What do you say to supporters who feel you let the side down?`
          : `The supporters expected more from you today${ctx.lastMatchScoreline ? ` (${ctx.lastMatchScoreline})` : ''}. What went wrong out there?`,
        options: [
          {
            id: 'take_responsibility',
            label: 'Take full responsibility and apologise to the fans.',
            tone: 'humble',
            previewHint: 'Honest accountability (+Media, +Manager Rel, +Teammates)',
            journalistReaction: 'The press room softens — reporters respect a player willing to front up.',
            headlineGenerated: `${ctx.playerName} holds hands up after tough ${ctx.clubName} outing`,
            memoryTag: 'took_responsibility',
            memorySummary: 'Publicly took accountability after a difficult match.',
            effects: {
              deltaMediaRel: 5,
              deltaPublicPopularity: 3,
              deltaReputation: 1,
              deltaManagerRel: 4,
              deltaManagerTrust: 2,
              deltaTeammateRel: 4,
              deltaMorale: 1,
              deltaRivalryIntensity: 0,
            },
          },
          {
            id: 'defend_respectfully',
            label: 'Defend your effort respectfully while crediting the opposition.',
            tone: 'defensive',
            previewHint: 'Measured defence (Context-sensitive — modest if defeat)',
            journalistReaction: lostBig
              ? 'Several journalists look sceptical given the final scoreline.'
              : 'Your balanced explanation draws mixed nods from the floor.',
            headlineGenerated: `${ctx.playerName} defends work rate despite frustrating afternoon`,
            memoryTag: 'defended_display',
            memorySummary: 'Defended performance to the media following scrutiny.',
            effects: {
              deltaMediaRel: lostBig ? -2 : 1,
              deltaPublicPopularity: lostBig ? -2 : 1,
              deltaReputation: lostBig ? -1 : 0,
              deltaManagerRel: -1,
              deltaManagerTrust: 0,
              deltaTeammateRel: 1,
              deltaMorale: 2,
              deltaRivalryIntensity: 0,
            },
          },
          {
            id: 'promise_bounce_back',
            label: 'Promise the supporters a much sharper display next time out.',
            tone: 'professional',
            previewHint: 'Determined response (+Popularity, +Manager Rel, +Morale)',
            journalistReaction: `${j.name} notes your resolve to put it right immediately.`,
            headlineGenerated: `${ctx.playerName} vows immediate response for ${ctx.clubName}`,
            memoryTag: 'promised_response',
            memorySummary: 'Vowed to respond immediately after a sub-par outing.',
            effects: {
              deltaMediaRel: 3,
              deltaPublicPopularity: 3,
              deltaReputation: 1,
              deltaManagerRel: 3,
              deltaManagerTrust: 1,
              deltaTeammateRel: 2,
              deltaMorale: 3,
              deltaRivalryIntensity: 0,
            },
          },
        ],
      };
    },
  },
  // 3. Post-Victory / Current Form (Context-sensitive confidence!)
  {
    id: 'pq_current_form_spotlight',
    category: 'current_form',
    triggers: ['post_important_match', 'post_derby', 'post_trophy', 'career_milestone', 'media_interview'],
    isEligible: () => true,
    build: (ctx, j) => {
      const strongForm =
        ctx.lastMatchResult === 'W' ||
        (ctx.lastMatchRating !== null && ctx.lastMatchRating !== undefined && ctx.lastMatchRating >= 7.2) ||
        (ctx.averageRating !== null && ctx.averageRating !== undefined && ctx.averageRating >= 7.0);
      return {
        id: `q-${ctx.absoluteDay}-form`,
        templateId: 'pq_current_form_spotlight',
        category: 'current_form',
        journalistName: j.name,
        outletName: j.outlet,
        prompt: strongForm
          ? `Your recent form for ${ctx.clubName} has drawn rave reviews across the league. Do you feel you're playing the best football of your career?`
          : `Consistency has been a talking point around ${ctx.clubName} recently. How do you assess your own form right now?`,
        options: [
          {
            id: 'credit_team_work',
            label: "It's all down to the work on the training pitch and my teammates.",
            tone: 'humble',
            previewHint: 'Team-first answer (+Teammates, +Manager Rel, +Media)',
            journalistReaction: `${j.name} praises your grounded leadership in front of the cameras.`,
            headlineGenerated: `${ctx.playerName} credits ${ctx.clubName} teammates for purple patch`,
            memoryTag: 'praised_squad_form',
            memorySummary: 'Shared personal form credit generously with teammates.',
            effects: {
              deltaMediaRel: 4,
              deltaPublicPopularity: 3,
              deltaReputation: 2,
              deltaManagerRel: 3,
              deltaManagerTrust: 1,
              deltaTeammateRel: 5,
              deltaMorale: 2,
              deltaRivalryIntensity: 0,
            },
          },
          {
            id: 'confident_peak',
            label: "I back my ability against anyone in this division — I'm just getting started.",
            tone: 'confident',
            previewHint: strongForm
              ? 'Star confidence (+Reputation, +Popularity after strong form)'
              : 'Risky boast while form is shaky (-Media, -Popularity)',
            journalistReaction: strongForm
              ? 'Reporters love the superstar swagger backed up by pitch output.'
              : 'Eyebrows shoot up across the press room — bold talk without recent results invites scrutiny.',
            headlineGenerated: strongForm
              ? `Unstoppable ${ctx.playerName}: "I'm just getting started"`
              : `Critics question ${ctx.playerName}'s bold boast amid mixed form`,
            memoryTag: 'confident_form_quote',
            memorySummary: 'Made a bold public statement about personal form.',
            effects: strongForm
              ? {
                  deltaMediaRel: 2,
                  deltaPublicPopularity: 5,
                  deltaReputation: 4,
                  deltaManagerRel: 1,
                  deltaManagerTrust: 0,
                  deltaTeammateRel: 0,
                  deltaMorale: 4,
                  deltaRivalryIntensity: 1,
                }
              : {
                  deltaMediaRel: -4,
                  deltaPublicPopularity: -4,
                  deltaReputation: -2,
                  deltaManagerRel: -3,
                  deltaManagerTrust: -1,
                  deltaTeammateRel: -1,
                  deltaMorale: 1,
                  deltaRivalryIntensity: 0,
                },
          },
          {
            id: 'stay_hungry',
            label: "There's still plenty to sharpen — I'm never satisfied.",
            tone: 'professional',
            previewHint: 'Elite mentality (+Manager Rel, +Reputation, +Media)',
            journalistReaction: 'Seasoned journalists highlight your elite mindset.',
            headlineGenerated: `Driven ${ctx.playerName} demands even higher standards`,
            effects: {
              deltaMediaRel: 3,
              deltaPublicPopularity: 2,
              deltaReputation: 2,
              deltaManagerRel: 4,
              deltaManagerTrust: 2,
              deltaTeammateRel: 2,
              deltaMorale: 2,
              deltaRivalryIntensity: 0,
            },
          },
        ],
      };
    },
  },
  // 4. Manager Relationship Question
  {
    id: 'pq_manager_backing',
    category: 'manager_relationship',
    triggers: ['pre_important_match', 'post_important_match', 'post_controversial_match', 'media_interview', 'club_announcement'],
    isEligible: (ctx) => Boolean(ctx.clubName),
    build: (ctx, j) => {
      const tenseWithBoss = ctx.managerRelScore < 45;
      return {
        id: `q-${ctx.absoluteDay}-mgr`,
        templateId: 'pq_manager_backing',
        category: 'manager_relationship',
        journalistName: j.name,
        outletName: j.outlet,
        prompt: tenseWithBoss
          ? `There's been talk in the papers about tension between you and the ${ctx.clubName} manager. How would you describe your working relationship right now?`
          : `The ${ctx.clubName} manager has spoken about your tactical role this season. How are you adapting to his demands?`,
        options: [
          {
            id: 'full_backing',
            label: 'I respect the manager completely and learn from him every day.',
            tone: 'professional',
            previewHint: 'Strong public backing (+Manager Rel, +Trust, +Media)',
            journalistReaction: 'Your public loyalty shuts down any gossip immediately.',
            headlineGenerated: `${ctx.playerName} gives emphatic backing to ${ctx.clubName} boss`,
            memoryTag: 'backed_manager_publicly',
            memorySummary: 'Publicly backed the manager in a press conference.',
            effects: {
              deltaMediaRel: 3,
              deltaPublicPopularity: 2,
              deltaReputation: 1,
              deltaManagerRel: 6,
              deltaManagerTrust: 3,
              deltaTeammateRel: 2,
              deltaMorale: 2,
              deltaRivalryIntensity: 0,
            },
          },
          {
            id: 'keep_private',
            label: 'Conversations between player and manager stay inside the dressing room.',
            tone: 'deflecting',
            previewHint: 'Diplomatic boundary (+Manager Rel, neutral Media)',
            journalistReaction: `${j.name} smiles — a classic veteran press-conference deflection.`,
            headlineGenerated: `${ctx.playerName} keeps dressing-room talks strictly private`,
            effects: {
              deltaMediaRel: 0,
              deltaPublicPopularity: 1,
              deltaReputation: 1,
              deltaManagerRel: 2,
              deltaManagerTrust: 1,
              deltaTeammateRel: 2,
              deltaMorale: 1,
              deltaRivalryIntensity: 0,
            },
          },
          {
            id: 'question_tactics',
            label: 'Every player has views on tactics — sometimes we see things differently.',
            tone: 'critical',
            previewHint: 'Sparks headlines (-Manager Rel, -Trust, +Media drama)',
            journalistReaction: 'Every phone in the press room lights up — you just gave them tomorrow’s back page.',
            headlineGenerated: `Rift? ${ctx.playerName} hints at tactical disagreement with ${ctx.clubName} boss`,
            memoryTag: 'public_manager_criticism',
            memorySummary: 'Publicly hinted at tactical disagreements with the manager.',
            effects: {
              deltaMediaRel: -3,
              deltaPublicPopularity: -2,
              deltaReputation: -1,
              deltaManagerRel: -9,
              deltaManagerTrust: -5,
              deltaTeammateRel: -2,
              deltaMorale: -2,
              deltaRivalryIntensity: 0,
            },
          },
        ],
      };
    },
  },
  // 5. Teammate Performances Question
  {
    id: 'pq_teammate_praise',
    category: 'teammate_performances',
    triggers: ['pre_important_match', 'post_important_match', 'post_derby', 'post_trophy', 'media_interview'],
    isEligible: (ctx) => Boolean(ctx.teammateName),
    build: (ctx, j) => ({
      id: `q-${ctx.absoluteDay}-mate`,
      templateId: 'pq_teammate_praise',
      category: 'teammate_performances',
      journalistName: j.name,
      outletName: j.outlet,
      prompt: `${ctx.teammateName} has been a focal point in ${ctx.clubName}'s dressing room lately. What is it like playing alongside them?`,
      options: [
        {
          id: 'lavish_praise',
          label: `${ctx.teammateName} is top class — having them in the side makes us all sharper.`,
          tone: 'humble',
          previewHint: 'Boosts dressing-room bond (+Teammates, +Media, +Popularity)',
          journalistReaction: `${j.name} highlights the strong unity inside ${ctx.clubName}.`,
          headlineGenerated: `${ctx.playerName} hails "top class" teammate ${ctx.teammateName}`,
          memoryTag: 'praised_teammate_media',
          memorySummary: `Praised ${ctx.teammateName} warmly in the press.`,
          effects: {
            deltaMediaRel: 3,
            deltaPublicPopularity: 3,
            deltaReputation: 1,
            deltaManagerRel: 2,
            deltaManagerTrust: 1,
            deltaTeammateRel: 6,
            deltaMorale: 3,
            deltaRivalryIntensity: 0,
          },
        },
        {
          id: 'collective_focus',
          label: "Everyone in the squad plays their part — it's never about just one individual.",
          tone: 'professional',
          previewHint: 'Balanced squad-first reply (+Manager Rel, +Teammates)',
          journalistReaction: 'Your composed squad-first perspective resonates well.',
          headlineGenerated: `${ctx.playerName} stresses collective strength at ${ctx.clubName}`,
          effects: {
            deltaMediaRel: 2,
            deltaPublicPopularity: 1,
            deltaReputation: 1,
            deltaManagerRel: 3,
            deltaManagerTrust: 1,
            deltaTeammateRel: 3,
            deltaMorale: 1,
            deltaRivalryIntensity: 0,
          },
        },
        {
          id: 'push_standards',
          label: 'We push each other hard every day — nobody can afford to relax here.',
          tone: 'confident',
          previewHint: 'High-standards edge (+Reputation, +Manager Rel)',
          journalistReaction: 'Reporters note the fierce competitive culture inside the camp.',
          headlineGenerated: `${ctx.playerName} outlines ruthless standards inside ${ctx.clubName}`,
          effects: {
            deltaMediaRel: 1,
            deltaPublicPopularity: 2,
            deltaReputation: 2,
            deltaManagerRel: 2,
            deltaManagerTrust: 1,
            deltaTeammateRel: 1,
            deltaMorale: 2,
            deltaRivalryIntensity: 0,
          },
        },
      ],
    }),
  },
  // 6. Transfer Rumours & Contract Situations
  {
    id: 'pq_transfer_contract_rumours',
    category: 'transfer_rumours',
    triggers: ['transfer_development', 'club_announcement', 'media_interview', 'pre_important_match'],
    isEligible: (ctx) => ctx.hasTransferOffers || ctx.contractExpiringSoon,
    build: (ctx, j) => {
      const targetClub = ctx.transferOfferClubName ?? 'several major clubs';
      return {
        id: `q-${ctx.absoluteDay}-trf`,
        templateId: 'pq_transfer_contract_rumours',
        category: ctx.contractExpiringSoon ? 'contract_situations' : 'transfer_rumours',
        journalistName: j.name,
        outletName: j.outlet,
        prompt: ctx.contractExpiringSoon
          ? `With your ${ctx.clubName} contract entering a crucial phase, can supporters expect you to commit your future here?`
          : `Reports link you strongly with ${targetClub}. Are you tempted by a move away from ${ctx.clubName}?`,
        options: [
          {
            id: 'committed_here',
            label: `I'm fully focused on giving everything for ${ctx.clubName}.`,
            tone: 'professional',
            previewHint: 'Calms fans and manager (+Manager Rel, +Popularity, +Teammates)',
            journalistReaction: 'Supporters will breathe easier reading your words tonight.',
            headlineGenerated: `${ctx.playerName} reaffirms commitment to ${ctx.clubName}`,
            memoryTag: 'reaffirmed_club_commitment',
            memorySummary: `Publicly pledged focus to ${ctx.clubName} amid transfer noise.`,
            effects: {
              deltaMediaRel: 3,
              deltaPublicPopularity: 4,
              deltaReputation: 1,
              deltaManagerRel: 5,
              deltaManagerTrust: 2,
              deltaTeammateRel: 3,
              deltaMorale: 2,
              deltaRivalryIntensity: 0,
            },
          },
          {
            id: 'leave_to_agent',
            label: 'My agent handles off-pitch discussions — my job is performing on Saturday.',
            tone: 'deflecting',
            previewHint: 'Smooth professional deferral (+Media, +Reputation)',
            journalistReaction: `${j.name} notes that you kept all doors open without causing friction.`,
            headlineGenerated: `${ctx.playerName} leaves future talks in agent's hands`,
            effects: {
              deltaMediaRel: 2,
              deltaPublicPopularity: 1,
              deltaReputation: 2,
              deltaManagerRel: 0,
              deltaManagerTrust: 0,
              deltaTeammateRel: 0,
              deltaMorale: 1,
              deltaRivalryIntensity: 0,
            },
          },
          {
            id: 'ambitious_hint',
            label: 'Every ambitious footballer wants to test themselves at the highest level.',
            tone: 'confident',
            previewHint: 'Signals ambition (+Reputation, -Manager Rel, -Club Popularity)',
            journalistReaction: 'Transfer reporters immediately start typing breaking-news alerts.',
            headlineGenerated: `${ctx.playerName} fuels transfer talk with ambitious hint`,
            memoryTag: 'flirted_with_transfer',
            memorySummary: 'Publicly hinted at openness to a bigger club move.',
            effects: {
              deltaMediaRel: 1,
              deltaPublicPopularity: -2,
              deltaReputation: 3,
              deltaManagerRel: -5,
              deltaManagerTrust: -3,
              deltaTeammateRel: -2,
              deltaMorale: 1,
              deltaRivalryIntensity: 0,
            },
          },
        ],
      };
    },
  },
  // 7. National Team Ambitions
  {
    id: 'pq_national_team_ambitions',
    category: 'national_team_ambitions',
    triggers: ['media_interview', 'post_important_match', 'career_milestone', 'post_trophy'],
    isEligible: (ctx) => ctx.nationalTeamSupported && Boolean(ctx.nationalTeamName),
    build: (ctx, j) => ({
      id: `q-${ctx.absoluteDay}-intl`,
      templateId: 'pq_national_team_ambitions',
      category: 'national_team_ambitions',
      journalistName: j.name,
      outletName: j.outlet,
      prompt: ctx.isInternationalCapped
        ? `You've worn the ${ctx.nationalTeamName} shirt already — how much does representing your country mean to your ambitions this season?`
        : `Fans back home are asking when you'll earn a ${ctx.nationalTeamName} call-up. Do you think you're ready for international football?`,
      options: [
        {
          id: 'earn_through_club',
          label: `Representing ${ctx.nationalTeamName} is the ultimate honour — I have to earn it every week with ${ctx.clubName}.`,
          tone: 'humble',
          previewHint: 'Classy international mindset (+Reputation, +Popularity, +Media)',
          journalistReaction: 'Both national and club reporters applaud the balance of pride and humility.',
          headlineGenerated: `${ctx.playerName} eyes ${ctx.nationalTeamName} honour through club consistency`,
          effects: {
            deltaMediaRel: 4,
            deltaPublicPopularity: 4,
            deltaReputation: 3,
            deltaManagerRel: 3,
            deltaManagerTrust: 1,
            deltaTeammateRel: 2,
            deltaMorale: 3,
            deltaRivalryIntensity: 0,
          },
        },
        {
          id: 'ready_now',
          label: `I believe I'm ready right now if the ${ctx.nationalTeamName} manager calls.`,
          tone: 'confident',
          previewHint: 'Self-assured pitch (+Reputation, +Morale)',
          journalistReaction: `${j.name} sends the clip straight to the national sports desk.`,
          headlineGenerated: `${ctx.playerName} declares readiness for ${ctx.nationalTeamName} stage`,
          effects: {
            deltaMediaRel: 2,
            deltaPublicPopularity: 3,
            deltaReputation: 3,
            deltaManagerRel: 0,
            deltaManagerTrust: 0,
            deltaTeammateRel: 0,
            deltaMorale: 4,
            deltaRivalryIntensity: 0,
          },
        },
        {
          id: 'club_first_only',
          label: 'Right now I only think about the next fixture for my club.',
          tone: 'professional',
          previewHint: 'Single-minded club focus (+Manager Rel, +Trust)',
          journalistReaction: 'Short and disciplined — your club boss will love that response.',
          headlineGenerated: `${ctx.playerName} insists club focus comes first`,
          effects: {
            deltaMediaRel: 1,
            deltaPublicPopularity: 1,
            deltaReputation: 1,
            deltaManagerRel: 4,
            deltaManagerTrust: 2,
            deltaTeammateRel: 2,
            deltaMorale: 1,
            deltaRivalryIntensity: 0,
          },
        },
      ],
    }),
  },
  // 8. Upcoming Opponent / Club Expectations / Cup Final
  {
    id: 'pq_upcoming_expectations',
    category: 'upcoming_opponents',
    triggers: ['pre_important_match', 'pre_cup_final', 'pre_derby', 'club_announcement'],
    isEligible: (ctx) => Boolean(ctx.opponentName || ctx.clubName),
    build: (ctx, j) => {
      const opp = ctx.opponentName ?? 'our next opponents';
      const isFinal = ctx.competitionName?.toLowerCase().includes('final');
      return {
        id: `q-${ctx.absoluteDay}-opp`,
        templateId: 'pq_upcoming_expectations',
        category: isFinal ? 'club_expectations' : 'upcoming_opponents',
        journalistName: j.name,
        outletName: j.outlet,
        prompt: isFinal
          ? `A trophy is on the line against ${opp}. How do you handle the weight of expectation on a stage like this?`
          : `${opp} arrive with real quality across the pitch. How is ${ctx.clubName} preparing to unlock them?`,
        options: [
          {
            id: 'tactical_discipline',
            label: 'Big matches are decided by discipline, composure, and taking our chances.',
            tone: 'professional',
            previewHint: 'Sharp tactical answer (+Manager Rel, +Media, +Reputation)',
            journalistReaction: `${j.name} praises your tactical maturity ahead of kickoff.`,
            headlineGenerated: `${ctx.playerName} outlines blueprint to overcome ${opp}`,
            effects: {
              deltaMediaRel: 3,
              deltaPublicPopularity: 2,
              deltaReputation: 2,
              deltaManagerRel: 4,
              deltaManagerTrust: 2,
              deltaTeammateRel: 2,
              deltaMorale: 2,
              deltaRivalryIntensity: 0,
            },
          },
          {
            id: 'embrace_pressure',
            label: 'This is why you become a professional footballer — we embrace the pressure.',
            tone: 'confident',
            previewHint: 'Big-game aura (+Popularity, +Reputation, +Morale)',
            journalistReaction: 'Fans across social feeds rally around your big-match mentality.',
            headlineGenerated: `${ctx.playerName}: "We embrace the big-match pressure"`,
            effects: {
              deltaMediaRel: 3,
              deltaPublicPopularity: 4,
              deltaReputation: 3,
              deltaManagerRel: 2,
              deltaManagerTrust: 1,
              deltaTeammateRel: 2,
              deltaMorale: 4,
              deltaRivalryIntensity: 1,
            },
          },
          {
            id: 'dismiss_opponent',
            label: 'If we play our game, they simply will not be able to live with us.',
            tone: 'critical',
            previewHint: 'Provocative edge (+Rivalry Heat, -Media, risky with Manager)',
            journalistReaction: 'Reporters gasp slightly — that quote is going straight onto the opposing dressing-room wall.',
            headlineGenerated: `Sparks fly as ${ctx.playerName} dismisses ${opp} threat`,
            memoryTag: 'dismissed_opponent',
            memorySummary: `Made a dismissive pre-match remark about ${opp}.`,
            effects: {
              deltaMediaRel: -3,
              deltaPublicPopularity: 2,
              deltaReputation: 1,
              deltaManagerRel: -3,
              deltaManagerTrust: -1,
              deltaTeammateRel: 0,
              deltaMorale: 3,
              deltaRivalryIntensity: 4,
            },
          },
        ],
      };
    },
  },
  // 9. Trophy / Personal Achievement Celebration
  {
    id: 'pq_trophy_achievement',
    category: 'personal_achievements',
    triggers: ['post_trophy', 'career_milestone', 'post_derby'],
    isEligible: (ctx) => Boolean(ctx.trophyName || (ctx.lastMatchGoals ?? 0) >= 2 || ctx.lastMatchResult === 'W'),
    build: (ctx, j) => ({
      id: `q-${ctx.absoluteDay}-ach`,
      templateId: 'pq_trophy_achievement',
      category: 'personal_achievements',
      journalistName: j.name,
      outletName: j.outlet,
      prompt: ctx.trophyName
        ? `You've just lifted ${ctx.trophyName}! Who is the first person you want to dedicate this triumph to?`
        : `A memorable showcase out there today — how proud are you of what you're building at ${ctx.clubName}?`,
      options: [
        {
          id: 'dedicate_family_fans',
          label: 'My family, my teammates, and every supporter who believed in us.',
          tone: 'humble',
          previewHint: 'Heartfelt dedication (+Popularity, +Teammates, +Media, +Reputation)',
          journalistReaction: 'Warm applause ripples across the press suite.',
          headlineGenerated: `${ctx.playerName} dedicates unforgettable moment to family and fans`,
          memoryTag: 'dedicated_to_family',
          memorySummary: 'Dedicated a landmark football achievement to family and supporters.',
          effects: {
            deltaMediaRel: 5,
            deltaPublicPopularity: 6,
            deltaReputation: 4,
            deltaManagerRel: 3,
            deltaManagerTrust: 1,
            deltaTeammateRel: 5,
            deltaMorale: 5,
            deltaRivalryIntensity: 0,
          },
        },
        {
          id: 'hungry_for_more',
          label: 'Moments like this are special, and they only make me hungrier for the next trophy.',
          tone: 'confident',
          previewHint: 'Champion’s drive (+Reputation, +Manager Rel, +Popularity)',
          journalistReaction: `${j.name} hails the relentless winning mentality.`,
          headlineGenerated: `"Just the beginning" — ${ctx.playerName} hungry for more silverware`,
          effects: {
            deltaMediaRel: 3,
            deltaPublicPopularity: 4,
            deltaReputation: 5,
            deltaManagerRel: 4,
            deltaManagerTrust: 2,
            deltaTeammateRel: 2,
            deltaMorale: 4,
            deltaRivalryIntensity: 0,
          },
        },
      ],
    }),
  },
];

function getSessionHeader(
  trigger: PressConferenceTrigger,
  ctx: PressGenerationContext
): { title: string; subtitle: string } {
  switch (trigger) {
    case 'pre_derby':
      return {
        title: `${ctx.derbyName ?? 'Derby'} Pre-Match Press Conference`,
        subtitle: `Media briefing ahead of ${ctx.clubName} vs ${ctx.opponentName ?? 'Rivals'}`,
      };
    case 'post_derby':
      return {
        title: `${ctx.derbyName ?? 'Derby'} Post-Match Press Conference`,
        subtitle: `Full-time media reaction (${ctx.lastMatchScoreline ?? 'FT'})`,
      };
    case 'pre_cup_final':
      return {
        title: 'Final Pre-Match Press Conference',
        subtitle: `Spotlight briefing ahead of ${ctx.competitionName ?? 'the Final'}`,
      };
    case 'post_trophy':
      return {
        title: `${ctx.trophyName ?? 'Trophy'} Winners Press Conference`,
        subtitle: 'Championship celebration media briefing',
      };
    case 'post_controversial_match':
      return {
        title: 'Post-Match Media Scrutiny',
        subtitle: `Journalists seek answers following ${ctx.clubName}'s tough result`,
      };
    case 'transfer_development':
      return {
        title: 'Transfer & Future Media Briefing',
        subtitle: `Reporters ask about interest around ${ctx.playerName}`,
      };
    case 'club_announcement':
      return {
        title: `${ctx.clubName} Club Media Briefing`,
        subtitle: 'Official press room appearance',
      };
    case 'career_milestone':
      return {
        title: 'Career Milestone Interview',
        subtitle: 'Special feature with the football press',
      };
    case 'pre_important_match':
      return {
        title: `Pre-Match Press Conference vs ${ctx.opponentName ?? 'Key Rival'}`,
        subtitle: `Media preview for ${ctx.clubName}`,
      };
    case 'post_important_match':
      return {
        title: 'Post-Match Press Conference',
        subtitle: `Journalists react to ${ctx.clubName} vs ${ctx.opponentName ?? 'Opposition'}`,
      };
    case 'media_interview':
    default:
      return {
        title: 'Scheduled Football Press Interview',
        subtitle: `${ctx.clubName} training ground media room`,
      };
  }
}

/**
 * Generates a contextual 2-question Press Conference session (offline, anti-repetition).
 * Respects cooldowns so press conferences NEVER spam every single match.
 */
export function generatePressConferenceSession(
  ctx: PressGenerationContext,
  trigger: PressConferenceTrigger,
  options?: { force?: boolean; questionCount?: number }
): {
  pressState: PlayerPressState;
  session: PressConferenceSession | null;
} {
  const state = normalizePlayerPressState(ctx.pressState);
  if (state.activeSession && !state.activeSession.dismissed) {
    return { pressState: state, session: null };
  }

  const highPriorityTrigger =
    trigger === 'pre_derby' ||
    trigger === 'post_derby' ||
    trigger === 'pre_cup_final' ||
    trigger === 'post_trophy' ||
    trigger === 'media_interview';

  const minGapDays = highPriorityTrigger ? 3 : 6;
  if (!options?.force && ctx.absoluteDay - state.lastPressAbsoluteDay < minGapDays) {
    return { pressState: state, session: null };
  }

  // Natural pacing: never force press conference on routine matches
  if (!options?.force && !highPriorityTrigger) {
    const roll = hashSeed(`pc-press:${ctx.careerId}:${ctx.absoluteDay}:${trigger}`) % 100;
    const chance = trigger === 'post_controversial_match' || trigger === 'transfer_development' ? 75 : 55;
    if (roll >= chance) {
      return { pressState: state, session: null };
    }
  }

  const desiredCount = Math.max(2, Math.min(3, options?.questionCount ?? 2));
  const primaryPool = QUESTION_TEMPLATES.filter(
    (t) => t.triggers.includes(trigger) && t.isEligible(ctx)
  );
  const fallbackPool = QUESTION_TEMPLATES.filter(
    (t) => !t.triggers.includes(trigger) && t.isEligible(ctx)
  );

  // Prefer templates not asked recently across primary first, then fresh fallback before ever repeating
  const recentSet = new Set(state.recentQuestionTemplateIds.slice(0, 8));
  const sortFresh = (list: QuestionTemplateDef[]) =>
    [...list].sort((a, b) => {
      const aRecent = state.recentQuestionTemplateIds.indexOf(a.id);
      const bRecent = state.recentQuestionTemplateIds.indexOf(b.id);
      const aScore = aRecent === -1 ? -100 : -aRecent;
      const bScore = bRecent === -1 ? -100 : -bRecent;
      if (aScore !== bScore) return aScore - bScore;
      const aHash = hashSeed(`${a.id}:${ctx.careerId}:${ctx.absoluteDay}`);
      const bHash = hashSeed(`${b.id}:${ctx.careerId}:${ctx.absoluteDay}`);
      return aHash - bHash;
    });

  const ordered = [
    ...sortFresh(primaryPool.filter((t) => !recentSet.has(t.id))),
    ...sortFresh(fallbackPool.filter((t) => !recentSet.has(t.id))),
    ...sortFresh(primaryPool.filter((t) => recentSet.has(t.id))),
    ...sortFresh(fallbackPool.filter((t) => recentSet.has(t.id))),
  ];
  const pickedTemplates: QuestionTemplateDef[] = [];
  const usedCategories = new Set<PressQuestionCategory>();

  for (const tpl of ordered) {
    if (pickedTemplates.length >= desiredCount) break;
    if (pickedTemplates.some((p) => p.id === tpl.id)) continue;
    if (usedCategories.has(tpl.category) && ordered.length > desiredCount) continue;
    pickedTemplates.push(tpl);
    usedCategories.add(tpl.category);
  }

  if (pickedTemplates.length === 0) {
    return { pressState: state, session: null };
  }

  const questions: PressConferenceQuestion[] = pickedTemplates.map((tpl, idx) => {
    const jIdx = hashSeed(`${ctx.careerId}:${ctx.absoluteDay}:${tpl.id}:${idx}`) % JOURNALISTS.length;
    const built = tpl.build(ctx, JOURNALISTS[jIdx]);
    return {
      ...built,
      id: `${built.id}-${idx}`,
    };
  });

  const nowMs = ctx.nowMs ?? Date.now();
  const header = getSessionHeader(trigger, ctx);
  const session: PressConferenceSession = {
    id: `press-${trigger}-w${ctx.weekNumber}d${ctx.absoluteDay}-${nowMs.toString(36)}`,
    trigger,
    title: header.title,
    subtitle: header.subtitle,
    clubId: ctx.clubId ?? undefined,
    clubName: ctx.clubName,
    opponentName: ctx.opponentName ?? undefined,
    derbyName: ctx.derbyName ?? undefined,
    dateLabel: ctx.dateLabel,
    weekNumber: ctx.weekNumber,
    absoluteDay: ctx.absoluteDay,
    questions,
    answers: [],
    completed: false,
    dismissed: false,
    createdAt: new Date(nowMs).toISOString(),
  };

  return {
    session,
    pressState: {
      ...state,
      activeSession: session,
      lastPressAbsoluteDay: ctx.absoluteDay,
      recentQuestionTemplateIds: [
        ...pickedTemplates.map((t) => t.id),
        ...state.recentQuestionTemplateIds,
      ].slice(0, 30),
    },
  };
}

export function answerPressConferenceQuestionInState(params: {
  pressState: PlayerPressState;
  sessionId: string;
  questionId: string;
  optionId: string;
}): {
  answered: boolean;
  pressState: PlayerPressState;
  option: PressConferenceOption | null;
  question: PressConferenceQuestion | null;
  appliedLabels: string[];
  sessionCompleted: boolean;
} {
  const state = normalizePlayerPressState(params.pressState);
  const session = state.activeSession;
  if (!session || session.id !== params.sessionId || session.completed) {
    return {
      answered: false,
      pressState: state,
      option: null,
      question: null,
      appliedLabels: [],
      sessionCompleted: false,
    };
  }
  if (session.answers.some((a) => a.questionId === params.questionId)) {
    return {
      answered: false,
      pressState: state,
      option: null,
      question: null,
      appliedLabels: [],
      sessionCompleted: session.completed,
    };
  }

  const question = session.questions.find((q) => q.id === params.questionId);
  const option = question?.options.find((o) => o.id === params.optionId) ?? null;
  if (!question || !option) {
    return {
      answered: false,
      pressState: state,
      option: null,
      question: null,
      appliedLabels: [],
      sessionCompleted: false,
    };
  }

  const appliedLabels = formatEffectsSummary(option.effects);
  const answerRec: PressConferenceAnswerRecord = {
    questionId: question.id,
    templateId: question.templateId,
    category: question.category,
    prompt: question.prompt,
    chosenOptionId: option.id,
    chosenLabel: option.label,
    tone: option.tone,
    headlineGenerated: option.headlineGenerated,
    appliedLabels,
  };

  const nextAnswers = [...session.answers, answerRec];
  const sessionCompleted = nextAnswers.length >= session.questions.length;
  const nextSession: PressConferenceSession = {
    ...session,
    answers: nextAnswers,
    completed: sessionCompleted,
  };

  const nextNotableQuotes = option.memoryTag
    ? [
        {
          dateLabel: session.dateLabel,
          tag: option.memoryTag,
          quote: option.label,
          tone: option.tone,
        },
        ...state.pastNotableQuotes,
      ].slice(0, 20)
    : state.pastNotableQuotes;

  let nextHistory = state.history;
  let nextTotalCompleted = state.totalCompleted;
  if (sessionCompleted) {
    let mediaSum = 0;
    let repSum = 0;
    for (const ans of nextAnswers) {
      const q = session.questions.find((qq) => qq.id === ans.questionId);
      const opt = q?.options.find((oo) => oo.id === ans.chosenOptionId);
      if (opt) {
        mediaSum += opt.effects.deltaMediaRel;
        repSum += opt.effects.deltaReputation;
      }
    }
    const histEntry: PressConferenceHistoryEntry = {
      id: session.id,
      trigger: session.trigger,
      title: session.title,
      dateLabel: session.dateLabel,
      weekNumber: session.weekNumber,
      answers: nextAnswers,
      overallMediaDelta: mediaSum,
      overallReputationDelta: repSum,
    };
    nextHistory = [histEntry, ...state.history].slice(0, 40);
    nextTotalCompleted = state.totalCompleted + 1;
  }

  return {
    answered: true,
    option,
    question,
    appliedLabels,
    sessionCompleted,
    pressState: {
      ...state,
      activeSession: nextSession,
      history: nextHistory,
      totalCompleted: nextTotalCompleted,
      pastNotableQuotes: nextNotableQuotes,
    },
  };
}

export function dismissCompletedPressConferenceInState(
  rawState: PlayerPressState | undefined | null,
  sessionId: string
): PlayerPressState {
  const state = normalizePlayerPressState(rawState);
  if (!state.activeSession || state.activeSession.id !== sessionId) return state;
  if (!state.activeSession.completed) return state;
  return {
    ...state,
    activeSession: null,
  };
}

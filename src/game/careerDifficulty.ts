/**
 * Central Player Career & Match Difficulty Configuration.
 *
 * Single source of truth for all four difficulty levels:
 *   - easy
 *   - normal
 *   - hard
 *   - very_hard
 *
 * Every match AI module and every Player Career simulation system (starting profile,
 * club opportunities, contracts & salaries, negotiations, manager trust & selection,
 * training & match development, transfers, sponsorships, trophies/awards, and
 * international call-ups) reads from this configuration.
 *
 * Anti-cheat guarantee:
 *   Match parameters ONLY govern tactical intelligence, anticipation, organization,
 *   pressing triggers, decision tempo, and natural execution variance. They NEVER
 *   boost AI top sprint speed, stamina physics, or goalkeeper dive ceilings, and
 *   NEVER penalize user player ratings, shot spread, or user goalkeeper reflexes.
 */

export type CareerDifficultyTier = 'easy' | 'normal' | 'hard' | 'very_hard';

export interface MatchDifficultyTuning {
  /** Opposing AI shot error multiplier (lower = cleaner composure & shot selection, still attribute-driven). */
  shotErrorScale: number;
  /** Opposing AI pass scatter multiplier. */
  passErrorScale: number;
  /** Opposing GK read/positioning error scale (always preserves human reaction floor & rating spread). */
  gkDecisionErrorScale: number;
  /** Decision reaction delay in seconds before AI initiates a new ball action. */
  decisionDelaySec: number;
  /** Staggered tactical re-evaluation cooldown multiplier. */
  thinkCooldownScale: number;
  /** Pressing urgency & trigger intensity. */
  pressIntensity: number;
  /** Standing/sliding tackle timing & decision quality (not physics reach cheating). */
  tackleAccuracy: number;
  /** Patience to pick high-xG chances vs hurried low-percentage shots. */
  shootPatience: number;
  /** Secondary passing-lane shadow & interception weight. */
  laneBlockWeight: number;
  /** Off-ball attacking run intelligence & timing. */
  attackRunQuality: number;
  /** Vision for incisive through balls & switches of play. */
  throughBallVision: number;
  /** Dynamic tactical adaptation to scoreline, game clock & game state. */
  tacticalAdaptation: number;
  /** User AI teammate support quality (1.0 on Hard/Very Hard — never nerfs user teammates). */
  teammateSupportScale: number;
  /** Vertical & horizontal defensive block compactness (0.55..1.30). */
  compactness: number;
  /** Sensitivity to pressing triggers (touchline traps, backpasses, slow turns). */
  pressTriggerSensitivity: number;
  /** Speed of mental transition into counter-attacks after winning possession. */
  counterTransitionSpeed: number;
  /** Likelihood of quick one-two wall passes, overlaps & flank switches. */
  comboPlayFrequency: number;
  /** Strength of in-match adaptation to repeated user attacking habits (0..1). */
  habitAdaptationStrength: number;
  /** Tactical urgency when jogging into defensive/attacking positions (never exceeds normal run speed). */
  offBallCloseDownRate: number;
  /** Penalty-box marking tightness on cutbacks and far-post runs. */
  defensiveBoxMarking: number;
}

export interface StartingProfileDifficultyTuning {
  /** Base target overall before position/archetype shaping. */
  baseStartOvr: number;
  /** Mental polish offset (composure, vision, tactical awareness, positioning). */
  mentalPolishDelta: number;
  /** Technical refinement offset (ball control, passing/finishing polish). */
  technicalRefinementDelta: number;
  /** Physical maturity offset (stamina, strength, balance — keeps athletic profile realistic). */
  physicalRawDelta: number;
  /** Extra preservation on primary positional identity traits so higher difficulty feels raw, not flatly nerfed. */
  primaryIdentityScale: number;
  /** Minimum realistic potential ceiling (never arbitrarily caps elite career upside). */
  potentialFloor: number;
  /** Club OVR threshold where a starting prospect realistically expects meaningful pathway/minutes. */
  recommendedMaxStartClubOvr: number;
  /** Elite club OVR threshold where breaking in on Day 1 is significantly tougher. */
  eliteClubStartGateOvr: number;
}

export interface EconomyDifficultyTuning {
  /** Multiplier on realistic starting & club contract weekly salaries. */
  startingSalaryScale: number;
  /** Multiplier on signing bonuses. */
  signingBonusScale: number;
  /** Multiplier on appearance and goal/clean-sheet bonuses. */
  performanceBonusScale: number;
  /** Multiplier on club's maximum acceptable wage headroom during negotiations. */
  clubMaxBudgetMultiplier: number;
  /** Wage demand ratio (vs club cap) accepted cleanly without counter. */
  negotiationAcceptRatio: number;
  /** Wage demand ratio (vs club cap) up to which club submits a counter-offer. */
  negotiationCounterMaxRatio: number;
  /** Wage demand ratio (vs club cap) at which club withdraws from talks. */
  negotiationWithdrawRatio: number;
  /** Maximum negotiation rounds before club loses patience. */
  negotiationMaxRounds: number;
  /** Extra OVR/trust hurdle required when requesting a higher squad role in talks. */
  roleUpgradeDifficultyOffset: number;
  /** Multiplier on contract renewal wage raises. */
  renewalRaiseScale: number;
  /** Offset on sponsorship minimum reputation requirement. */
  sponsorshipMinRepOffset: number;
  /** Offset on sponsorship minimum OVR requirement. */
  sponsorshipMinOvrOffset: number;
  /** Multiplier on sponsorship weekly payout. */
  sponsorshipIncomeScale: number;
}

export interface SelectionDifficultyTuning {
  /** Offset applied to initial day-1 manager trust. */
  initialTrustOffset: number;
  /** Offset applied to initial day-1 football reputation. */
  initialReputationOffset: number;
  /** Effective rating adjustment when comparing user vs squad incumbents for selection. */
  selectionRatingOffset: number;
  /** Minimum manager trust to comfortably start high-stakes fixtures against top opponents. */
  highStakesTrustRequirement: number;
  /** Minimum manager trust below which even a strong-OVR player faces bench rotation. */
  minTrustForAutoStart: number;
  /** Minimum match sharpness expected for reliable Starting XI selection. */
  minSharpnessForStart: number;
  /** Scaling factor for positive post-match manager trust gains. */
  positiveTrustScale: number;
  /** Scaling factor for negative post-match manager trust drops. */
  negativeTrustScale: number;
  /** Match rating threshold required to earn positive manager trust. */
  goodMatchRatingThreshold: number;
  /** Match rating threshold below which manager trust declines. */
  poorMatchRatingThreshold: number;
  /** Scaling factor for training-session manager trust gains. */
  trainingTrustScale: number;
  /** Weight of recent match form and training quality in Starting XI decisions. */
  formWeightInSelection: number;
}

export interface DevelopmentDifficultyTuning {
  /** Multiplier on training session XP gains. */
  trainingXpMultiplier: number;
  /** Multiplier on post-match XP gains. */
  matchXpMultiplier: number;
  /** Steepness of high-OVR growth resistance (78+ / 84+ OVR takes sustained elite form, never capped). */
  highOvrCurveSteepness: number;
  /** Bonus multiplier for standout 8.2+ match performances so elite play always progresses. */
  elitePerformanceBonusScale: number;
  /** Penalty multiplier for low-effort training or poor match ratings. */
  poorPerformancePenaltyScale: number;
  /** Scaling factor for XP required to gain +1 attribute point. */
  attributeThresholdScale: number;
}

export interface TransferDifficultyTuning {
  /** Offset on max club OVR willing to bid above player's current OVR. */
  maxClubOvrReachOffset: number;
  /** Minimum career appearances before elite (82+ OVR) clubs make serious offers. */
  eliteClubMinApps: number;
  /** Minimum average match rating before elite (82+ OVR) clubs show genuine interest. */
  eliteClubMinAvgRating: number;
  /** Minimum football reputation required for elite club transfer interest. */
  eliteClubMinReputation: number;
  /** Maximum simultaneous unsolicited transfer offers generated per window. */
  offerCountMax: number;
  /** Multiplier on transfer contract wage offers. */
  transferSalaryMultiplier: number;
  /** Offset on free-agent club OVR pool. */
  freeAgentClubOvrOffset: number;
}

export interface RecognitionDifficultyTuning {
  /** Scaling factor for positive reputation gains. */
  reputationGainScale: number;
  /** Scaling factor for reputation losses. */
  reputationLossScale: number;
  /** Scaling factor for media attention & profile momentum. */
  mediaAttentionScale: number;
  /** Offset on minimum season appearances required for trophies & major individual awards. */
  awardMinAppsOffset: number;
  /** Offset on average match rating threshold for major trophies & awards. */
  awardRatingThresholdOffset: number;
  /** Offset on team win-rate requirement for league & continental titles. */
  trophyWinRateOffset: number;
  /** Minimum match rating threshold to win Player of the Match. */
  potmMinRating: number;
  /** OVR hurdle offset for senior national team call-ups & starts. */
  intlCallUpOvrOffset: number;
  /** Minimum club appearances before senior national team consideration. */
  intlMinApps: number;
  /** Minimum average club match rating for national team selection. */
  intlMinAvgRating: number;
}

export interface CareerDifficultyConfig {
  id: CareerDifficultyTier;
  label: string;
  tagline: string;
  description: string;
  matchSummary: string;
  careerSummary: string;
  startingOvrHint: string;
  match: MatchDifficultyTuning;
  startingProfile: StartingProfileDifficultyTuning;
  economy: EconomyDifficultyTuning;
  selection: SelectionDifficultyTuning;
  development: DevelopmentDifficultyTuning;
  transfers: TransferDifficultyTuning;
  recognition: RecognitionDifficultyTuning;
}

export function normalizeCareerDifficultyTier(
  difficulty?: string | null
): CareerDifficultyTier {
  switch (difficulty) {
    case 'easy':
    case 'rookie':
      return 'easy';
    case 'hard':
    case 'legend':
      return 'hard';
    case 'very_hard':
      return 'very_hard';
    case 'normal':
    case 'pro':
    default:
      return 'normal';
  }
}

export const CAREER_DIFFICULTY_CONFIGS: Record<CareerDifficultyTier, CareerDifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    tagline: 'Forgiving gameplay, faster growth & smoother entry into the Starting XI',
    description:
      'Opponents leave more space and make more errors, teammates offer stronger support, contracts are more favourable, and breaking into the Starting XI is more forgiving.',
    matchSummary: 'Looser opponent pressing, more AI errors, helpful teammate runs.',
    careerSummary: 'Stronger starting profile, favourable wages, faster development & forgiving trust.',
    startingOvrHint: '~70–72 OVR polished prospect',
    match: {
      shotErrorScale: 1.68,
      passErrorScale: 1.65,
      gkDecisionErrorScale: 1.72,
      decisionDelaySec: 0.36,
      thinkCooldownScale: 1.72,
      pressIntensity: 0.72,
      tackleAccuracy: 0.70,
      shootPatience: 0.62,
      laneBlockWeight: 0.34,
      attackRunQuality: 0.64,
      throughBallVision: 0.54,
      tacticalAdaptation: 0.22,
      teammateSupportScale: 1.22,
      compactness: 0.58,
      pressTriggerSensitivity: 0.62,
      counterTransitionSpeed: 0.65,
      comboPlayFrequency: 0.45,
      habitAdaptationStrength: 0.0,
      offBallCloseDownRate: 0.72,
      defensiveBoxMarking: 0.66,
    },
    startingProfile: {
      baseStartOvr: 70,
      mentalPolishDelta: 3,
      technicalRefinementDelta: 2,
      physicalRawDelta: 1,
      primaryIdentityScale: 1.0,
      potentialFloor: 87,
      recommendedMaxStartClubOvr: 88,
      eliteClubStartGateOvr: 94,
    },
    economy: {
      startingSalaryScale: 1.14,
      signingBonusScale: 1.18,
      performanceBonusScale: 1.12,
      clubMaxBudgetMultiplier: 1.30,
      negotiationAcceptRatio: 1.08,
      negotiationCounterMaxRatio: 1.42,
      negotiationWithdrawRatio: 1.72,
      negotiationMaxRounds: 4,
      roleUpgradeDifficultyOffset: -3,
      renewalRaiseScale: 1.15,
      sponsorshipMinRepOffset: -4,
      sponsorshipMinOvrOffset: -2,
      sponsorshipIncomeScale: 1.15,
    },
    selection: {
      initialTrustOffset: 7,
      initialReputationOffset: 5,
      selectionRatingOffset: 2.5,
      highStakesTrustRequirement: 40,
      minTrustForAutoStart: 36,
      minSharpnessForStart: 44,
      positiveTrustScale: 1.28,
      negativeTrustScale: 0.68,
      goodMatchRatingThreshold: 6.3,
      poorMatchRatingThreshold: 5.5,
      trainingTrustScale: 1.25,
      formWeightInSelection: 0.85,
    },
    development: {
      trainingXpMultiplier: 1.28,
      matchXpMultiplier: 1.24,
      highOvrCurveSteepness: 0.85,
      elitePerformanceBonusScale: 1.10,
      poorPerformancePenaltyScale: 0.65,
      attributeThresholdScale: 0.90,
    },
    transfers: {
      maxClubOvrReachOffset: 3,
      eliteClubMinApps: 3,
      eliteClubMinAvgRating: 6.7,
      eliteClubMinReputation: 36,
      offerCountMax: 4,
      transferSalaryMultiplier: 1.10,
      freeAgentClubOvrOffset: 2,
    },
    recognition: {
      reputationGainScale: 1.26,
      reputationLossScale: 0.65,
      mediaAttentionScale: 1.20,
      awardMinAppsOffset: -1,
      awardRatingThresholdOffset: -0.20,
      trophyWinRateOffset: -0.05,
      potmMinRating: 7.3,
      intlCallUpOvrOffset: -3,
      intlMinApps: 2,
      intlMinAvgRating: 6.4,
    },
  },

  normal: {
    id: 'normal',
    label: 'Normal',
    tagline: 'Balanced, authentic pro career with sharper AI & realistic expectations',
    description:
      'Opponents punish clear mistakes and organise intelligently. Starting spots, contracts, steady player growth, and club moves must be earned through consistent football.',
    matchSummary: 'Disciplined opponents that punish mistakes and play structured football.',
    careerSummary: 'Realistic starting wages, competitive squad roles & steady earned growth.',
    startingOvrHint: '~67–68 OVR emerging pro',
    match: {
      shotErrorScale: 0.94,
      passErrorScale: 0.92,
      gkDecisionErrorScale: 0.90,
      decisionDelaySec: 0.15,
      thinkCooldownScale: 0.78,
      pressIntensity: 1.12,
      tackleAccuracy: 0.97,
      shootPatience: 0.96,
      laneBlockWeight: 0.78,
      attackRunQuality: 0.98,
      throughBallVision: 0.92,
      tacticalAdaptation: 0.72,
      teammateSupportScale: 1.02,
      compactness: 0.86,
      pressTriggerSensitivity: 0.88,
      counterTransitionSpeed: 0.92,
      comboPlayFrequency: 0.78,
      habitAdaptationStrength: 0.25,
      offBallCloseDownRate: 0.94,
      defensiveBoxMarking: 0.88,
    },
    startingProfile: {
      baseStartOvr: 67,
      mentalPolishDelta: 0,
      technicalRefinementDelta: 0,
      physicalRawDelta: 0,
      primaryIdentityScale: 1.0,
      potentialFloor: 86,
      recommendedMaxStartClubOvr: 82,
      eliteClubStartGateOvr: 86,
    },
    economy: {
      startingSalaryScale: 0.98,
      signingBonusScale: 0.95,
      performanceBonusScale: 0.98,
      clubMaxBudgetMultiplier: 1.18,
      negotiationAcceptRatio: 1.03,
      negotiationCounterMaxRatio: 1.28,
      negotiationWithdrawRatio: 1.48,
      negotiationMaxRounds: 3,
      roleUpgradeDifficultyOffset: 0,
      renewalRaiseScale: 1.00,
      sponsorshipMinRepOffset: 0,
      sponsorshipMinOvrOffset: 0,
      sponsorshipIncomeScale: 1.00,
    },
    selection: {
      initialTrustOffset: 0,
      initialReputationOffset: 0,
      selectionRatingOffset: -0.5,
      highStakesTrustRequirement: 54,
      minTrustForAutoStart: 50,
      minSharpnessForStart: 56,
      positiveTrustScale: 0.95,
      negativeTrustScale: 1.08,
      goodMatchRatingThreshold: 6.8,
      poorMatchRatingThreshold: 6.0,
      trainingTrustScale: 0.95,
      formWeightInSelection: 1.05,
    },
    development: {
      trainingXpMultiplier: 0.96,
      matchXpMultiplier: 0.95,
      highOvrCurveSteepness: 1.05,
      elitePerformanceBonusScale: 1.05,
      poorPerformancePenaltyScale: 1.05,
      attributeThresholdScale: 1.02,
    },
    transfers: {
      maxClubOvrReachOffset: 0,
      eliteClubMinApps: 8,
      eliteClubMinAvgRating: 7.1,
      eliteClubMinReputation: 48,
      offerCountMax: 3,
      transferSalaryMultiplier: 0.98,
      freeAgentClubOvrOffset: 0,
    },
    recognition: {
      reputationGainScale: 0.95,
      reputationLossScale: 1.08,
      mediaAttentionScale: 0.96,
      awardMinAppsOffset: 1,
      awardRatingThresholdOffset: 0.08,
      trophyWinRateOffset: 0.02,
      potmMinRating: 7.65,
      intlCallUpOvrOffset: 0,
      intlMinApps: 5,
      intlMinAvgRating: 6.8,
    },
  },

  hard: {
    id: 'hard',
    label: 'Hard',
    tagline: 'Demanding tactical AI, fierce squad battles & cautious club finances',
    description:
      'Opponents press cohesively, block passing lanes, and counter with intent. Incumbents hold onto starting spots, clubs negotiate firmly, and attribute growth demands sustained effort.',
    matchSummary: 'Compact pressing, lane anticipation, dangerous counters & habit reading.',
    careerSummary: 'Rawer starting profile, tougher contracts, hard-earned starts & selective transfers.',
    startingOvrHint: '~64–66 OVR raw prospect',
    match: {
      shotErrorScale: 0.80,
      passErrorScale: 0.78,
      gkDecisionErrorScale: 0.68,
      decisionDelaySec: 0.075,
      thinkCooldownScale: 0.50,
      pressIntensity: 1.36,
      tackleAccuracy: 1.14,
      shootPatience: 1.18,
      laneBlockWeight: 1.12,
      attackRunQuality: 1.20,
      throughBallVision: 1.16,
      tacticalAdaptation: 1.10,
      teammateSupportScale: 1.0,
      compactness: 1.12,
      pressTriggerSensitivity: 1.18,
      counterTransitionSpeed: 1.18,
      comboPlayFrequency: 1.14,
      habitAdaptationStrength: 0.65,
      offBallCloseDownRate: 1.14,
      defensiveBoxMarking: 1.12,
    },
    startingProfile: {
      baseStartOvr: 64,
      mentalPolishDelta: -3,
      technicalRefinementDelta: -2,
      physicalRawDelta: -1,
      primaryIdentityScale: 1.05,
      potentialFloor: 86,
      recommendedMaxStartClubOvr: 77,
      eliteClubStartGateOvr: 82,
    },
    economy: {
      startingSalaryScale: 0.85,
      signingBonusScale: 0.78,
      performanceBonusScale: 0.86,
      clubMaxBudgetMultiplier: 1.10,
      negotiationAcceptRatio: 0.98,
      negotiationCounterMaxRatio: 1.17,
      negotiationWithdrawRatio: 1.32,
      negotiationMaxRounds: 3,
      roleUpgradeDifficultyOffset: 3,
      renewalRaiseScale: 0.88,
      sponsorshipMinRepOffset: 5,
      sponsorshipMinOvrOffset: 2,
      sponsorshipIncomeScale: 0.88,
    },
    selection: {
      initialTrustOffset: -6,
      initialReputationOffset: -4,
      selectionRatingOffset: -2.5,
      highStakesTrustRequirement: 64,
      minTrustForAutoStart: 62,
      minSharpnessForStart: 66,
      positiveTrustScale: 0.74,
      negativeTrustScale: 1.38,
      goodMatchRatingThreshold: 7.2,
      poorMatchRatingThreshold: 6.3,
      trainingTrustScale: 0.75,
      formWeightInSelection: 1.28,
    },
    development: {
      trainingXpMultiplier: 0.75,
      matchXpMultiplier: 0.76,
      highOvrCurveSteepness: 1.28,
      elitePerformanceBonusScale: 1.12,
      poorPerformancePenaltyScale: 1.30,
      attributeThresholdScale: 1.16,
    },
    transfers: {
      maxClubOvrReachOffset: -3,
      eliteClubMinApps: 14,
      eliteClubMinAvgRating: 7.45,
      eliteClubMinReputation: 60,
      offerCountMax: 3,
      transferSalaryMultiplier: 0.88,
      freeAgentClubOvrOffset: -2,
    },
    recognition: {
      reputationGainScale: 0.74,
      reputationLossScale: 1.38,
      mediaAttentionScale: 0.80,
      awardMinAppsOffset: 4,
      awardRatingThresholdOffset: 0.26,
      trophyWinRateOffset: 0.06,
      potmMinRating: 7.95,
      intlCallUpOvrOffset: 2.5,
      intlMinApps: 9,
      intlMinAvgRating: 7.15,
    },
  },

  very_hard: {
    id: 'very_hard',
    label: 'Very Hard',
    tagline: 'Uncompromising pro career: adaptive AI, fierce competition & earned stardom',
    description:
      'Elite tactical opponents adapt to your habits, press triggers, and exploit space. Breaking into top clubs, earning manager trust, winning trophies, and reaching superstar wages require sustained excellence.',
    matchSummary: 'Adaptive tactical AI, ruthless transitions, tight box marking & pressing traps.',
    careerSummary: 'Conservative wages, fierce XI competition, gradual development & elite award bars.',
    startingOvrHint: '~61–64 OVR unproven prospect',
    match: {
      shotErrorScale: 0.70,
      passErrorScale: 0.68,
      gkDecisionErrorScale: 0.56,
      decisionDelaySec: 0.042,
      thinkCooldownScale: 0.36,
      pressIntensity: 1.52,
      tackleAccuracy: 1.22,
      shootPatience: 1.30,
      laneBlockWeight: 1.32,
      attackRunQuality: 1.36,
      throughBallVision: 1.34,
      tacticalAdaptation: 1.32,
      teammateSupportScale: 1.0,
      compactness: 1.28,
      pressTriggerSensitivity: 1.36,
      counterTransitionSpeed: 1.32,
      comboPlayFrequency: 1.34,
      habitAdaptationStrength: 1.0,
      offBallCloseDownRate: 1.24,
      defensiveBoxMarking: 1.26,
    },
    startingProfile: {
      baseStartOvr: 61,
      mentalPolishDelta: -6,
      technicalRefinementDelta: -4,
      physicalRawDelta: -2,
      primaryIdentityScale: 1.10,
      potentialFloor: 86,
      recommendedMaxStartClubOvr: 73,
      eliteClubStartGateOvr: 78,
    },
    economy: {
      startingSalaryScale: 0.74,
      signingBonusScale: 0.62,
      performanceBonusScale: 0.76,
      clubMaxBudgetMultiplier: 1.05,
      negotiationAcceptRatio: 0.96,
      negotiationCounterMaxRatio: 1.11,
      negotiationWithdrawRatio: 1.22,
      negotiationMaxRounds: 2,
      roleUpgradeDifficultyOffset: 6,
      renewalRaiseScale: 0.78,
      sponsorshipMinRepOffset: 10,
      sponsorshipMinOvrOffset: 4,
      sponsorshipIncomeScale: 0.76,
    },
    selection: {
      initialTrustOffset: -12,
      initialReputationOffset: -8,
      selectionRatingOffset: -4.2,
      highStakesTrustRequirement: 74,
      minTrustForAutoStart: 72,
      minSharpnessForStart: 74,
      positiveTrustScale: 0.58,
      negativeTrustScale: 1.68,
      goodMatchRatingThreshold: 7.5,
      poorMatchRatingThreshold: 6.6,
      trainingTrustScale: 0.60,
      formWeightInSelection: 1.48,
    },
    development: {
      trainingXpMultiplier: 0.58,
      matchXpMultiplier: 0.60,
      highOvrCurveSteepness: 1.50,
      elitePerformanceBonusScale: 1.18,
      poorPerformancePenaltyScale: 1.55,
      attributeThresholdScale: 1.30,
    },
    transfers: {
      maxClubOvrReachOffset: -6,
      eliteClubMinApps: 20,
      eliteClubMinAvgRating: 7.75,
      eliteClubMinReputation: 70,
      offerCountMax: 2,
      transferSalaryMultiplier: 0.80,
      freeAgentClubOvrOffset: -4,
    },
    recognition: {
      reputationGainScale: 0.58,
      reputationLossScale: 1.65,
      mediaAttentionScale: 0.68,
      awardMinAppsOffset: 7,
      awardRatingThresholdOffset: 0.44,
      trophyWinRateOffset: 0.10,
      potmMinRating: 8.2,
      intlCallUpOvrOffset: 4.5,
      intlMinApps: 14,
      intlMinAvgRating: 7.45,
    },
  },
};

export function getCareerDifficultyConfig(
  difficulty?: string | null
): CareerDifficultyConfig {
  return CAREER_DIFFICULTY_CONFIGS[normalizeCareerDifficultyTier(difficulty)];
}

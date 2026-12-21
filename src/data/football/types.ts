import type { PlayerRole } from '../../game/types';

export type LeagueId =
  // Tier 1 — Original 12 top-flight competitions
  | 'premier-league'
  | 'la-liga'
  | 'bundesliga'
  | 'serie-a'
  | 'ligue-1'
  | 'liga-portugal'
  | 'belgian-pro-league'
  | 'eredivisie'
  | 'super-lig'
  | 'super-league-greece'
  | 'mls'
  | 'saudi-pro-league'
  // England (Tiers 2–4)
  | 'efl-championship'
  | 'efl-league-one'
  | 'efl-league-two'
  // Spain (Tiers 2–3, including Primera Federación regional groups)
  | 'segunda-division'
  | 'primera-federacion-g1'
  | 'primera-federacion-g2'
  // Germany (Tiers 2–3)
  | '2-bundesliga'
  | '3-liga'
  // Italy (Tiers 2–3, including Serie C Gironi A, B, C)
  | 'serie-b'
  | 'serie-c-a'
  | 'serie-c-b'
  | 'serie-c-c'
  // France (Tiers 2–3)
  | 'ligue-2'
  | 'championnat-national'
  // Portugal (Tiers 2–3, including Liga 3 Série A & B)
  | 'liga-portugal-2'
  | 'liga-3-a'
  | 'liga-3-b'
  // Belgium (Tier 2)
  | 'challenger-pro-league'
  // Netherlands (Tier 2)
  | 'eerste-divisie'
  // Turkey (Tier 2)
  | 'tff-1-lig'
  // Greece (Tier 2)
  | 'super-league-2-greece'
  // Saudi Arabia (Tier 2)
  | 'saudi-first-division';

export type PyramidCountryId =
  | 'england'
  | 'spain'
  | 'germany'
  | 'italy'
  | 'france'
  | 'portugal'
  | 'belgium'
  | 'netherlands'
  | 'turkey'
  | 'greece'
  | 'mls'
  | 'saudi-arabia';

export type MlsConference = 'Eastern' | 'Western';

export type LeagueRegionGroup = 'top5_europe' | 'uefa_6_10' | 'global';

export type NextSeasonRosterStatus =
  | 'under_contract_2027'
  | 'option_exercised_2027'
  | 'option_declined_2027'
  | 'out_of_contract_2027'
  | 'loan_ended_2027'
  | 'transfer_confirmed_2027'
  | 'retiring_2027'
  | 'decision_pending_2027';

export type PositionCode =
  | 'GK'
  | 'RB'
  | 'RWB'
  | 'CB'
  | 'LB'
  | 'LWB'
  | 'CDM'
  | 'CM'
  | 'CAM'
  | 'RM'
  | 'LM'
  | 'RW'
  | 'LW'
  | 'CF'
  | 'ST';

export type PositionLine = 'GK' | 'DEF' | 'MID' | 'ATT';

export type PreferredFoot = 'Right' | 'Left' | 'Both';

export type VerificationStatus = 'verified' | 'review_flagged';

export type PlayerRoleId =
  | 'fast_winger'
  | 'creative_winger'
  | 'inverted_winger'
  | 'defensive_fullback'
  | 'attacking_fullback'
  | 'ball_playing_cb'
  | 'defensive_cb'
  | 'deep_lying_playmaker'
  | 'box_to_box'
  | 'advanced_playmaker'
  | 'defensive_midfielder'
  | 'poacher'
  | 'target_striker'
  | 'complete_forward'
  | 'sweeper_keeper'
  | 'shot_stopper';

export interface PlayerRoleTacticalBias {
  /** Forward/deep positioning shift in possession (-0.06 deep .. +0.06 advanced) */
  attackDepthShift: number;
  /** Width shift in possession (-0.06 cut inside .. +0.06 hug touchline) */
  widthShift: number;
  /** Defensive hold shift out of possession (-0.05 deeper .. +0.04 higher press) */
  defendDepthShift: number;
  /** Crossing tendency multiplier for AI carrier */
  crossTendency: number;
  /** Long-shot / shooting eagerness multiplier for AI carrier */
  shootTendency: number;
  /** Through-ball / progressive pass tendency multiplier for AI carrier */
  throughPassTendency: number;
}

export interface PlayerRoleMeta {
  id: PlayerRoleId;
  name: string;
  shortLabel: string;
  description: string;
  validPositions: readonly PositionCode[];
  tacticalBias: PlayerRoleTacticalBias;
}

export interface OutfieldAttributes {
  kind: 'outfield';
  pace: number; // 1..99
  shooting: number; // 1..99
  passing: number; // 1..99
  dribbling: number; // 1..99
  defending: number; // 1..99
  physicality: number; // 1..99
}

export interface GoalkeeperAttributes {
  kind: 'goalkeeper';
  diving: number; // 1..99
  handling: number; // 1..99
  reflexes: number; // 1..99
  positioning: number; // 1..99
  distribution: number; // 1..99
  physicality: number; // 1..99
}

export type PlayerAttributes = OutfieldAttributes | GoalkeeperAttributes;

/**
 * Complete 26-attribute universal outfield rating profile (1..99 scale).
 * Every attribute connects directly to match simulation physics, AI, and fatigue calculations.
 */
export interface OutfieldDetailedAttributes {
  kind: 'outfield';
  // Physical (7)
  acceleration: number;
  sprintSpeed: number;
  agility: number;
  stamina: number;
  strength: number;
  jumping: number;
  balance: number;
  // Technical (12)
  ballControl: number;
  dribbling: number;
  shortPassing: number;
  longPassing: number;
  throughPassing: number;
  crossing: number;
  finishing: number;
  shotPower: number;
  longShots: number;
  heading: number;
  tackling: number;
  slidingTackle: number;
  // Mental (7)
  vision: number;
  composure: number;
  attackingPositioning: number;
  defensiveAwareness: number;
  interceptions: number;
  reactions: number;
  decisionMaking: number;
}

/**
 * Dedicated 10-attribute goalkeeper rating profile (1..99 scale).
 * Goalkeepers are evaluated strictly on goalkeeping capabilities.
 */
export interface GoalkeeperDetailedAttributes {
  kind: 'goalkeeper';
  diving: number;
  reflexes: number;
  handling: number;
  positioning: number;
  oneOnOne: number;
  aerialAbility: number;
  kicking: number;
  distribution: number;
  reactions: number;
  communication: number;
}

export type DetailedPlayerAttributes =
  | OutfieldDetailedAttributes
  | GoalkeeperDetailedAttributes;

export type OutfieldAttributeKey = Exclude<keyof OutfieldDetailedAttributes, 'kind'>;
export type GoalkeeperAttributeKey = Exclude<keyof GoalkeeperDetailedAttributes, 'kind'>;
export type AnyAttributeKey = OutfieldAttributeKey | GoalkeeperAttributeKey;

export type AttributeDisplayGroup =
  | 'pace'
  | 'shooting'
  | 'passing'
  | 'dribbling'
  | 'defending'
  | 'physical'
  | 'goalkeeping';

export interface AttributeDefinition {
  key: AnyAttributeKey;
  label: string;
  shortLabel: string;
  pillar: 'physical' | 'technical' | 'mental' | 'goalkeeping';
  displayGroup: AttributeDisplayGroup;
  definition: string;
  gameplayEffect: string;
}

export type PlayerArchetypeId =
  | 'playmaker'
  | 'speedster'
  | 'finisher'
  | 'winger'
  | 'target_forward'
  | 'box_to_box'
  | 'defensive_anchor'
  | 'ball_playing_defender'
  | 'goalkeeper_specialist';

export interface PlayerRecord {
  id: string;
  clubId: string;
  fullName: string;
  shortName: string;
  firstName?: string;
  lastName?: string;
  nationality: string;
  age: number;
  heightCm?: number;
  primaryPosition: PositionCode;
  secondaryPositions: PositionCode[];
  shirtNumber: number;
  preferredFoot: PreferredFoot;
  overall: number; // 1..99 Pitch Pro Mobile position-weighted primary rating
  /** Development potential ceiling (1..99) for career & prospect progression */
  potential?: number;
  attributes: PlayerAttributes; // 6-category summary (derived from detailedAttributes)
  detailedAttributes?: DetailedPlayerAttributes; // Full 26-stat outfield or 10-stat GK ratings
  role?: PlayerRoleId;
  archetype?: PlayerArchetypeId;
  isCreatedPlayer?: boolean;
  secondaryRatings?: Partial<Record<PositionCode, number>>;
  hairColor: string;
  skinTone: string;
  verificationStatus: VerificationStatus;
  verificationNote?: string;
  /** Registration season label (e.g. '2026/27' or '2026' for calendar-year MLS) */
  registrationSeason?: string;
  /** Separately tracked 2027 roster/contract decision (primarily for calendar-year MLS clubs as of 21 Nov 2026) */
  nextSeasonStatus?: NextSeasonRosterStatus;
  /** Specific note about confirmed 2027 contract decision, departure, loan end, or pending status */
  nextSeasonNote?: string;
}

export interface ClubKitPalette {
  label: string;
  jersey: string;
  jerseyShade: string;
  shorts: string;
  socks: string;
  accent: string;
}

export type BadgePattern = 'stripes' | 'sash' | 'hoops' | 'halves' | 'solid' | 'chevron' | 'diamond';

export interface ClubBadgeDesign {
  shape: 'circle' | 'shield' | 'diamond' | 'crest';
  pattern: BadgePattern;
  primary: string;
  secondary: string;
  accent: string;
  monogram: string;
}

export interface TeamRatingsSummary {
  overall: number;
  attack: number;
  midfield: number;
  defence: number;
}

export interface SquadVerificationMeta {
  status: VerificationStatus;
  verifiedDate: string; // YYYY-MM-DD
  source: string;
  note?: string;
  /** Separate summary of confirmed 2027 roster decisions (for MLS calendar-year tracking) */
  rosterDecisions2027Summary?: string;
}

export type FormationId =
  | '4-3-3'
  | '4-4-2'
  | '4-2-3-1'
  | '3-5-2'
  | '3-4-3'
  | '4-1-4-1';

export interface ClubMeta {
  id: string;
  leagueId: LeagueId;
  /** Original 2026/27 baseline division ID so squad lookups remain intact after promotion/relegation */
  baseLeagueId?: LeagueId;
  /** Current pyramid tier (1 = top flight, 2 = second tier, etc.) */
  tier?: number;
  name: string;
  shortName: string;
  code: string;
  country: string;
  /** Conference grouping for MLS clubs ('Eastern' | 'Western') */
  conference?: MlsConference;
  /** Regional group code for multi-group lower divisions (e.g. 'G1', 'G2', 'A', 'B', 'C') */
  regionalGroup?: string;
  /** True for B / II / U23 / Jong / Next Gen reserve teams subject to promotion & separation rules */
  isReserveTeam?: boolean;
  /** Parent senior club permanent ID when isReserveTeam is true */
  parentClubId?: string;
  /** Licensing flag for top-flight eligibility (e.g. Belgian Pro License / professional status) */
  hasTopFlightLicense?: boolean;
  stadium: string;
  tacticalStyle: string;
  defaultFormation: FormationId;
  badge: ClubBadgeDesign;
  homeKit: ClubKitPalette;
  awayKit: ClubKitPalette;
  ratings: TeamRatingsSummary;
  squadVerification: SquadVerificationMeta;
}

export interface LeagueMeta {
  id: LeagueId;
  name: string;
  shortName: string;
  country: string;
  countryCode: string;
  /** Canonical country pyramid identifier connecting parent and child tiers */
  pyramidCountryId?: PyramidCountryId;
  /** Pyramid level (1 = top flight, 2 = second tier, 3 = third tier, 4 = fourth tier) */
  tier: number;
  /** Directly superior division in the same national pyramid (undefined for Tier 1) */
  parentLeagueId?: LeagueId;
  /** Directly inferior division(s) feeding into this division */
  childLeagueIds?: readonly LeagueId[];
  /** Regional group label for multi-group divisions (e.g. 'Group 1', 'Girone A', 'Série A') */
  groupLabel?: string;
  /** True for closed competitions with no automatic promotion/relegation (MLS) */
  isClosed?: boolean;
  season: string;
  clubCount: number;
  regionGroup: LeagueRegionGroup;
  accentColor: string;
  secondaryColor: string;
  badgeText: string;
  verifiedDate: string;
  source: string;
}

export interface FormationSlot {
  slotIndex: number;
  label: PositionCode;
  engineRole: PlayerRole;
  acceptedPositions: PositionCode[];
  line: PositionLine;
  /** Normalized pitch position when attacking right (Blue home orientation) */
  normX: number;
  normY: number;
}

export interface FormationDefinition {
  id: FormationId;
  name: string;
  summary: string;
  slots: readonly FormationSlot[];
}

export type PositionFit = 'natural' | 'secondary' | 'out_of_position';

export interface TeamLineupSelection {
  clubId: string;
  formation: FormationId;
  /** Ordered 11 player IDs matching formation.slots[0..10] */
  starterIds: string[];
  /** Bench substitute player IDs */
  benchIds: string[];
}

export interface PlayerGameplayModifiers {
  // ---- Core Movement & Physical ----
  /** Sprint Speed top-speed multiplier (authoritatively driven by Sprint Speed) */
  speedScale: number;
  /** Acceleration responsiveness multiplier (authoritatively driven by Acceleration) */
  accelScale: number;
  /** Agility turning rate & sharp-cut retention multiplier */
  agilityScale: number;
  /** Balance stability under sprint/contact & stun recovery multiplier */
  balanceScale: number;
  /** Stamina drain multiplier (lower = slower fatigue accumulation) */
  staminaDrainScale: number;
  /** Strength physical shielding & standing duel multiplier */
  physicalScale: number;
  /** Jumping aerial contest reach multiplier */
  jumpingScale: number;

  // ---- Ball Control & Dribbling ----
  /** Dribbling speed retention & tight ball touch multiplier */
  dribbleScale: number;
  /** Ball Control first-touch settle speed multiplier (higher = cleaner/faster first touch) */
  controlScale: number;

  // ---- Passing & Vision ----
  /** Overall passing precision multiplier (alias / baseline) */
  passAccuracyScale: number;
  /** Short Passing precision & crispness multiplier */
  shortPassScale: number;
  /** Long Passing precision & range consistency multiplier */
  longPassScale: number;
  /** Through Passing space-weight & accuracy multiplier */
  throughPassScale: number;
  /** Crossing whipped/floated target precision multiplier */
  crossingScale: number;
  /** Vision open-lane recognition & AI pass-decision multiplier */
  visionScale: number;

  // ---- Shooting & Heading ----
  /** Shot Power velocity multiplier */
  shotPowerScale: number;
  /** Baseline shot spread multiplier (lower = tighter accuracy) */
  shotSpreadScale: number;
  /** Finishing box-range shot spread multiplier (lower = more clinical) */
  finishingSpreadScale: number;
  /** Long Shots distance shot spread multiplier (lower = more accurate from range) */
  longShotSpreadScale: number;
  /** Composure pressure-spread reduction multiplier (higher = calmer under pressure) */
  composureScale: number;
  /** Heading aerial accuracy & power multiplier */
  headingScale: number;
  /** Preferred-foot finishing bonus when angle suits natural foot */
  preferredFootBonus: number;

  // ---- Defending & Mental ----
  /** Overall tackle multiplier (alias / baseline) */
  tackleScale: number;
  /** Standing Tackle clean ball-winning multiplier */
  standingTackleScale: number;
  /** Sliding Tackle lunge speed & clean execution multiplier */
  slideTackleScale: number;
  /** Defensive Awareness goal-side marking & spacing multiplier */
  defAwarenessScale: number;
  /** Interceptions pass-lane anticipation & capture radius multiplier */
  interceptionScale: number;
  /** Reactions turnover response & loose-ball reaction multiplier */
  reactionsScale: number;
  /** Attacking Positioning off-ball channel creation multiplier */
  attackPosScale: number;
  /** Decision Making AI tempo & option selection multiplier */
  decisionScale: number;

  // ---- Dedicated Goalkeeper Simulation ----
  /** GK Diving lateral velocity multiplier */
  gkDiveSpeedScale: number;
  /** GK Diving + Reach fingertip save envelope multiplier */
  gkReachScale: number;
  /** GK Reflexes reaction speed & dive cooldown reduction multiplier */
  gkReflexScale: number;
  /** GK Handling clean catch vs parry retention multiplier */
  gkHandlingScale: number;
  /** GK Positioning angle bisector & step-out accuracy multiplier */
  gkPositioningScale: number;
  /** GK One-on-One rush closing & attacker narrowing multiplier */
  gkOneOnOneScale: number;
  /** GK Aerial Ability cross/high-ball claim height & box reach multiplier */
  gkAerialScale: number;
  /** GK Kicking goal-kick/clearance velocity & precision multiplier */
  gkKickingScale: number;
  /** GK Distribution short pass & throw accuracy multiplier */
  gkDistributionScale: number;
  /** GK Reactions rebound/deflection recovery speed multiplier */
  gkReactionsScale: number;
  /** GK Communication back-line marking cohesion bonus multiplier */
  gkCommunicationScale: number;
}

export interface ResolvedLineupPlayer {
  slot: FormationSlot;
  player: PlayerRecord;
  fit: PositionFit;
  effectiveOverall: number;
  modifiers: PlayerGameplayModifiers;
}

export interface ResolvedTeamLineup {
  club: ClubMeta;
  formation: FormationId;
  starters: ResolvedLineupPlayer[];
  bench: PlayerRecord[];
  ratings: TeamRatingsSummary;
}

import type {
  AnyAttributeKey,
  AttributeDefinition,
  AttributeDisplayGroup,
  DetailedPlayerAttributes,
  GoalkeeperAttributeKey,
  GoalkeeperAttributes,
  GoalkeeperDetailedAttributes,
  OutfieldAttributeKey,
  OutfieldAttributes,
  OutfieldDetailedAttributes,
  PlayerAttributes,
  PlayerRoleId,
  PlayerRoleMeta,
  PositionCode,
  PreferredFoot,
} from './types';

function clampRating(value: number): number {
  return Math.max(1, Math.min(99, Math.round(value)));
}

/**
 * Authoritative registry of all universal outfield (26) and goalkeeper (10) attributes:
 * every attribute has a clear definition, display grouping, and concrete gameplay effect.
 */
export const ATTRIBUTE_DEFINITIONS: Record<AnyAttributeKey, AttributeDefinition> = {
  // PHYSICAL (7)
  acceleration: {
    key: 'acceleration',
    label: 'Acceleration',
    shortLabel: 'ACC',
    pillar: 'physical',
    displayGroup: 'pace',
    definition: 'How rapidly a player builds speed from a standstill or after changing direction.',
    gameplayEffect: 'Directly controls movement acceleration rate when starting runs or bursting past markers.',
  },
  sprintSpeed: {
    key: 'sprintSpeed',
    label: 'Sprint Speed',
    shortLabel: 'SPD',
    pillar: 'physical',
    displayGroup: 'pace',
    definition: 'Maximum running velocity achieved at full stride.',
    gameplayEffect: 'Authoritatively determines top sprinting and running speed under equivalent fatigue.',
  },
  agility: {
    key: 'agility',
    label: 'Agility',
    shortLabel: 'AGI',
    pillar: 'physical',
    displayGroup: 'dribbling',
    definition: 'Sharpness when turning, pivoting, and shifting body weight at speed.',
    gameplayEffect: 'Controls turn rate and momentum retention during sharp cuts and dribbling changes.',
  },
  stamina: {
    key: 'stamina',
    label: 'Stamina',
    shortLabel: 'STA',
    pillar: 'physical',
    displayGroup: 'physical',
    definition: 'Capacity to sustain high-intensity sprinting and pressing across a full match.',
    gameplayEffect: 'Controls stamina drain rate and delays fatigue penalties to speed, passing, and shooting.',
  },
  strength: {
    key: 'strength',
    label: 'Strength',
    shortLabel: 'STR',
    pillar: 'physical',
    displayGroup: 'physical',
    definition: 'Upper- and lower-body physical power in duels and shielding contests.',
    gameplayEffect: 'Improves ball shielding, physical shoulder duels, and standing challenge dominance.',
  },
  jumping: {
    key: 'jumping',
    label: 'Jumping',
    shortLabel: 'JMP',
    pillar: 'physical',
    displayGroup: 'physical',
    definition: 'Vertical leap height when contesting crosses, corners, and lofted balls.',
    gameplayEffect: 'Extends aerial contest reach and win rate on crosses and high clearances.',
  },
  balance: {
    key: 'balance',
    label: 'Balance',
    shortLabel: 'BAL',
    pillar: 'physical',
    displayGroup: 'physical',
    definition: 'Stability when sprinting, turning tightly, or absorbing physical contact.',
    gameplayEffect: 'Reduces shot inaccuracy while sprinting/off-balance and speeds up recovery after challenges.',
  },

  // TECHNICAL (12)
  ballControl: {
    key: 'ballControl',
    label: 'Ball Control',
    shortLabel: 'CTR',
    pillar: 'technical',
    displayGroup: 'dribbling',
    definition: 'Softness and consistency of first touches when receiving passes or aerial balls.',
    gameplayEffect: 'Reduces first-touch settle delay and tightens ball cushion on fast or lofted passes.',
  },
  dribbling: {
    key: 'dribbling',
    label: 'Dribbling',
    shortLabel: 'DRI',
    pillar: 'technical',
    displayGroup: 'dribbling',
    definition: 'Close-control footwork when carrying the ball at pace past defenders.',
    gameplayEffect: 'Increases speed retained while dribbling and keeps touches tighter to feet.',
  },
  shortPassing: {
    key: 'shortPassing',
    label: 'Short Passing',
    shortLabel: 'SPA',
    pillar: 'technical',
    displayGroup: 'passing',
    definition: 'Accuracy and crispness of short-to-medium ground passes.',
    gameplayEffect: 'Tightens directional precision and pace of short ground passes.',
  },
  longPassing: {
    key: 'longPassing',
    label: 'Long Passing',
    shortLabel: 'LPA',
    pillar: 'technical',
    displayGroup: 'passing',
    definition: 'Precision on driven switches of play and lofted long balls.',
    gameplayEffect: 'Reduces scatter and improves weighting on long ground and lofted passes.',
  },
  throughPassing: {
    key: 'throughPassing',
    label: 'Through Passing',
    shortLabel: 'THR',
    pillar: 'technical',
    displayGroup: 'passing',
    definition: 'Ability to thread weighted passes into open space ahead of runners.',
    gameplayEffect: 'Sharpens directional accuracy and stride weighting on through balls.',
  },
  crossing: {
    key: 'crossing',
    label: 'Crossing',
    shortLabel: 'CRO',
    pillar: 'technical',
    displayGroup: 'passing',
    definition: 'Accuracy and whip on driven and floated deliveries into the penalty box.',
    gameplayEffect: 'Tightens cross landing accuracy toward attacking runners away from the goalkeeper.',
  },
  finishing: {
    key: 'finishing',
    label: 'Finishing',
    shortLabel: 'FIN',
    pillar: 'technical',
    displayGroup: 'shooting',
    definition: 'Clinical placement accuracy in scoring situations inside and around the box.',
    gameplayEffect: 'Directly narrows shot spread on close- and medium-range scoring chances.',
  },
  shotPower: {
    key: 'shotPower',
    label: 'Shot Power',
    shortLabel: 'PWR',
    pillar: 'technical',
    displayGroup: 'shooting',
    definition: 'Striking force generated behind shots on goal.',
    gameplayEffect: 'Directly increases ball velocity on shots and headers.',
  },
  longShots: {
    key: 'longShots',
    label: 'Long Shots',
    shortLabel: 'LSH',
    pillar: 'technical',
    displayGroup: 'shooting',
    definition: 'Shooting accuracy and control when striking from outside the penalty area.',
    gameplayEffect: 'Governs shot accuracy spread on long-range efforts.',
  },
  heading: {
    key: 'heading',
    label: 'Heading',
    shortLabel: 'HEA',
    pillar: 'technical',
    displayGroup: 'shooting',
    definition: 'Direction and power applied when heading crosses or clearing aerial balls.',
    gameplayEffect: 'Tightens header shot spread and adds power to attacking headers.',
  },
  tackling: {
    key: 'tackling',
    label: 'Tackling',
    shortLabel: 'TCK',
    pillar: 'technical',
    displayGroup: 'defending',
    definition: 'Timing and precision of standing tackles without committing fouls.',
    gameplayEffect: 'Increases standing-tackle win score and clean ball-poke reach.',
  },
  slidingTackle: {
    key: 'slidingTackle',
    label: 'Sliding Tackle',
    shortLabel: 'SLD',
    pillar: 'technical',
    displayGroup: 'defending',
    definition: 'Execution, reach, and cleanliness of committed sliding challenges.',
    gameplayEffect: 'Controls slide lunge speed, boot-to-ball reach, and recovery timing.',
  },

  // MENTAL (7)
  vision: {
    key: 'vision',
    label: 'Vision',
    shortLabel: 'VIS',
    pillar: 'mental',
    displayGroup: 'passing',
    definition: 'Awareness of passing lanes, teammate runs, and creative openings.',
    gameplayEffect: 'Improves pass-target lane recognition, through-ball weight, and AI playmaking choices.',
  },
  composure: {
    key: 'composure',
    label: 'Composure',
    shortLabel: 'CMP',
    pillar: 'mental',
    displayGroup: 'shooting',
    definition: 'Calmness and technical reliability when pressured by nearby opponents.',
    gameplayEffect: 'Reduces shot and pass accuracy degradation when defenders close down.',
  },
  attackingPositioning: {
    key: 'attackingPositioning',
    label: 'Attacking Positioning',
    shortLabel: 'POS',
    pillar: 'mental',
    displayGroup: 'shooting',
    definition: 'Intelligence of off-ball attacking runs into dangerous pockets and box space.',
    gameplayEffect: 'Sharpens AI off-ball space creation and box arrival positioning.',
  },
  defensiveAwareness: {
    key: 'defensiveAwareness',
    label: 'Defensive Awareness',
    shortLabel: 'DAW',
    pillar: 'mental',
    displayGroup: 'defending',
    definition: 'Tactical discipline in tracking runners and holding goal-side defensive shape.',
    gameplayEffect: 'Improves AI defensive marking tightness and goal-side positioning.',
  },
  interceptions: {
    key: 'interceptions',
    label: 'Interceptions',
    shortLabel: 'INT',
    pillar: 'mental',
    displayGroup: 'defending',
    definition: 'Anticipation to read and cut out opposition passes and loose balls.',
    gameplayEffect: 'Expands pass-interception capture radius and reading of loose passes.',
  },
  reactions: {
    key: 'reactions',
    label: 'Reactions',
    shortLabel: 'REA',
    pillar: 'mental',
    displayGroup: 'dribbling',
    definition: 'Speed of response to deflections, turnovers, and sudden match transitions.',
    gameplayEffect: 'Shortens turnover reaction delay, rebound recovery, and GK close-range response.',
  },
  decisionMaking: {
    key: 'decisionMaking',
    label: 'Decision Making',
    shortLabel: 'DEC',
    pillar: 'mental',
    displayGroup: 'passing',
    definition: 'Quality and speed of choosing when to pass, cross, dribble, or shoot.',
    gameplayEffect: 'Sharpens AI ball-carrier decision tempo and option evaluation.',
  },

  // GOALKEEPING (10 — separate category)
  diving: {
    key: 'diving',
    label: 'Diving',
    shortLabel: 'DIV',
    pillar: 'goalkeeping',
    displayGroup: 'goalkeeping',
    definition: 'Explosiveness and full-stretch reach when diving for shots toward the corners.',
    gameplayEffect: 'Directly controls goalkeeper dive velocity and lateral fingertip save reach.',
  },
  reflexes: {
    key: 'reflexes',
    label: 'Reflexes',
    shortLabel: 'REF',
    pillar: 'goalkeeping',
    displayGroup: 'goalkeeping',
    definition: 'Instantaneous shot-stopping reaction speed to sudden strikes and deflections.',
    gameplayEffect: 'Improves close-range save response window and shortens dive recovery cooldown.',
  },
  handling: {
    key: 'handling',
    label: 'Handling',
    shortLabel: 'HAN',
    pillar: 'goalkeeping',
    displayGroup: 'goalkeeping',
    definition: 'Reliability of catching and holding shots cleanly instead of spilling rebounds.',
    gameplayEffect: 'Raises clean-catch threshold over parries on powerful or wide shots.',
  },
  positioning: {
    key: 'positioning',
    label: 'Positioning',
    shortLabel: 'POS',
    pillar: 'goalkeeping',
    displayGroup: 'goalkeeping',
    definition: 'Accuracy of goal-line angle coverage relative to the ball and attackers.',
    gameplayEffect: 'Tightens GK goal-angle bisector tracking and step-out movement speed.',
  },
  oneOnOne: {
    key: 'oneOnOne',
    label: 'One-on-One',
    shortLabel: '1v1',
    pillar: 'goalkeeping',
    displayGroup: 'goalkeeping',
    definition: 'Composure, spread, and timing when rushing out to smother a breakaway attacker.',
    gameplayEffect: 'Improves GK 1v1 rush challenge reach and close-range shot narrowing.',
  },
  aerialAbility: {
    key: 'aerialAbility',
    label: 'Aerial Ability',
    shortLabel: 'AER',
    pillar: 'goalkeeping',
    displayGroup: 'goalkeeping',
    definition: 'Command of the penalty box when claiming high crosses and lofted balls.',
    gameplayEffect: 'Increases GK aerial claim height, reach, and decisive claiming of crosses.',
  },
  kicking: {
    key: 'kicking',
    label: 'Kicking',
    shortLabel: 'KCK',
    pillar: 'goalkeeping',
    displayGroup: 'goalkeeping',
    definition: 'Power and accuracy on goal kicks, clearances, and long punts downfield.',
    gameplayEffect: 'Increases GK clearance/goal-kick velocity and reduces directional scatter.',
  },
  distribution: {
    key: 'distribution',
    label: 'Distribution',
    shortLabel: 'DIS',
    pillar: 'goalkeeping',
    displayGroup: 'goalkeeping',
    definition: 'Accuracy and poise on short passes, throws, and buildup lobs to teammates.',
    gameplayEffect: 'Tightens accuracy of GK passes, throws, and lofted distribution.',
  },
  communication: {
    key: 'communication',
    label: 'Communication',
    shortLabel: 'COM',
    pillar: 'goalkeeping',
    displayGroup: 'goalkeeping',
    definition: 'Leadership in organizing the defensive line and calling runners in the box.',
    gameplayEffect: 'Adds a cohesive defensive-marking bonus to nearby teammates out of possession.',
  },
};

export const OUTFIELD_ATTRIBUTE_GROUPS: readonly {
  id: Exclude<AttributeDisplayGroup, 'goalkeeping'>;
  label: string;
  summaryKey: Exclude<keyof OutfieldAttributes, 'kind'>;
  keys: readonly OutfieldAttributeKey[];
}[] = [
  { id: 'pace', label: 'Pace', summaryKey: 'pace', keys: ['acceleration', 'sprintSpeed'] },
  {
    id: 'shooting',
    label: 'Shooting',
    summaryKey: 'shooting',
    keys: ['finishing', 'shotPower', 'longShots', 'heading', 'attackingPositioning', 'composure'],
  },
  {
    id: 'passing',
    label: 'Passing',
    summaryKey: 'passing',
    keys: ['shortPassing', 'longPassing', 'throughPassing', 'crossing', 'vision', 'decisionMaking'],
  },
  {
    id: 'dribbling',
    label: 'Dribbling',
    summaryKey: 'dribbling',
    keys: ['dribbling', 'ballControl', 'agility', 'reactions'],
  },
  {
    id: 'defending',
    label: 'Defending',
    summaryKey: 'defending',
    keys: ['defensiveAwareness', 'tackling', 'slidingTackle', 'interceptions'],
  },
  {
    id: 'physical',
    label: 'Physical',
    summaryKey: 'physicality',
    keys: ['stamina', 'strength', 'jumping', 'balance'],
  },
];

export const GOALKEEPER_ATTRIBUTE_KEYS: readonly GoalkeeperAttributeKey[] = [
  'diving',
  'reflexes',
  'handling',
  'positioning',
  'oneOnOne',
  'aerialAbility',
  'kicking',
  'distribution',
  'reactions',
  'communication',
];

/**
 * Priority attributes highlighted per position in the UI and reflected in position overall weights.
 */
export const POSITION_PRIORITY_ATTRIBUTES: Record<PositionCode, readonly AnyAttributeKey[]> = {
  CB: ['defensiveAwareness', 'tackling', 'interceptions', 'strength', 'heading', 'jumping', 'composure', 'sprintSpeed'],
  LB: ['sprintSpeed', 'acceleration', 'stamina', 'crossing', 'tackling', 'defensiveAwareness', 'interceptions', 'agility'],
  RB: ['sprintSpeed', 'acceleration', 'stamina', 'crossing', 'tackling', 'defensiveAwareness', 'interceptions', 'agility'],
  LWB: ['sprintSpeed', 'acceleration', 'stamina', 'crossing', 'dribbling', 'tackling', 'defensiveAwareness', 'agility'],
  RWB: ['sprintSpeed', 'acceleration', 'stamina', 'crossing', 'dribbling', 'tackling', 'defensiveAwareness', 'agility'],
  CDM: ['defensiveAwareness', 'interceptions', 'tackling', 'shortPassing', 'longPassing', 'vision', 'composure', 'stamina'],
  CM: ['shortPassing', 'longPassing', 'vision', 'ballControl', 'dribbling', 'stamina', 'composure', 'interceptions'],
  CAM: ['vision', 'throughPassing', 'shortPassing', 'dribbling', 'ballControl', 'agility', 'finishing', 'longShots'],
  LM: ['sprintSpeed', 'acceleration', 'dribbling', 'ballControl', 'crossing', 'agility', 'stamina', 'shortPassing'],
  RM: ['sprintSpeed', 'acceleration', 'dribbling', 'ballControl', 'crossing', 'agility', 'stamina', 'shortPassing'],
  LW: ['sprintSpeed', 'acceleration', 'dribbling', 'ballControl', 'crossing', 'agility', 'finishing', 'attackingPositioning'],
  RW: ['sprintSpeed', 'acceleration', 'dribbling', 'ballControl', 'crossing', 'agility', 'finishing', 'attackingPositioning'],
  ST: ['finishing', 'shotPower', 'attackingPositioning', 'composure', 'sprintSpeed', 'acceleration', 'heading', 'jumping'],
  CF: ['ballControl', 'vision', 'finishing', 'shortPassing', 'dribbling', 'composure', 'attackingPositioning', 'strength'],
  GK: ['diving', 'reflexes', 'handling', 'positioning', 'oneOnOne', 'aerialAbility', 'kicking', 'distribution'],
};

/**
 * 16 distinct football player roles that differentiate players in the same position
 * (both in individual attribute specialization and subtle AI tactical behavior).
 */
export const PLAYER_ROLES: Record<PlayerRoleId, PlayerRoleMeta> = {
  fast_winger: {
    id: 'fast_winger',
    name: 'Fast Winger',
    shortLabel: 'Fast Winger',
    description: 'Explosive touchline runner who stretches defences with raw pace and early crosses.',
    validPositions: ['LW', 'RW', 'LM', 'RM'],
    tacticalBias: { attackDepthShift: 0.04, widthShift: 0.05, defendDepthShift: 0.01, crossTendency: 1.25, shootTendency: 0.96, throughPassTendency: 0.95 },
  },
  creative_winger: {
    id: 'creative_winger',
    name: 'Creative Winger',
    shortLabel: 'Creative Winger',
    description: 'Technical wide playmaker who unlocks low blocks with vision, crossing, and link-up passes.',
    validPositions: ['LW', 'RW', 'LM', 'RM'],
    tacticalBias: { attackDepthShift: 0.01, widthShift: 0.02, defendDepthShift: 0, crossTendency: 1.3, shootTendency: 0.92, throughPassTendency: 1.28 },
  },
  inverted_winger: {
    id: 'inverted_winger',
    name: 'Inverted Winger',
    shortLabel: 'Inverted Winger',
    description: 'Cuts inside onto their stronger foot to combine centrally and attack goal directly.',
    validPositions: ['LW', 'RW', 'LM', 'RM'],
    tacticalBias: { attackDepthShift: 0.03, widthShift: -0.06, defendDepthShift: 0.01, crossTendency: 0.8, shootTendency: 1.24, throughPassTendency: 1.12 },
  },
  defensive_fullback: {
    id: 'defensive_fullback',
    name: 'Defensive Full-Back',
    shortLabel: 'Defensive FB',
    description: 'Disciplined wide defender focused on 1v1 duels, interceptions, and back-line security.',
    validPositions: ['LB', 'RB', 'LWB', 'RWB'],
    tacticalBias: { attackDepthShift: -0.05, widthShift: -0.02, defendDepthShift: -0.03, crossTendency: 0.85, shootTendency: 0.7, throughPassTendency: 0.95 },
  },
  attacking_fullback: {
    id: 'attacking_fullback',
    name: 'Attacking Full-Back',
    shortLabel: 'Attacking FB',
    description: 'High-energy overlapping runner who provides width, pace, and whipped deliveries.',
    validPositions: ['LB', 'RB', 'LWB', 'RWB'],
    tacticalBias: { attackDepthShift: 0.05, widthShift: 0.04, defendDepthShift: 0.01, crossTendency: 1.35, shootTendency: 0.85, throughPassTendency: 1.05 },
  },
  ball_playing_cb: {
    id: 'ball_playing_cb',
    name: 'Ball-Playing Centre-Back',
    shortLabel: 'Ball-Playing CB',
    description: 'Composed defender comfortable stepping into midfield and breaking lines with passes.',
    validPositions: ['CB'],
    tacticalBias: { attackDepthShift: 0.03, widthShift: 0.01, defendDepthShift: 0.01, crossTendency: 0.8, shootTendency: 0.75, throughPassTendency: 1.25 },
  },
  defensive_cb: {
    id: 'defensive_cb',
    name: 'Defensive Centre-Back',
    shortLabel: 'Stopper CB',
    description: 'Dominant physical marker prioritizing aerial duels, tackling, and box protection.',
    validPositions: ['CB'],
    tacticalBias: { attackDepthShift: -0.03, widthShift: 0, defendDepthShift: -0.02, crossTendency: 0.7, shootTendency: 0.7, throughPassTendency: 0.85 },
  },
  deep_lying_playmaker: {
    id: 'deep_lying_playmaker',
    name: 'Deep-Lying Playmaker',
    shortLabel: 'Deep Playmaker',
    description: 'Orchestrates tempo from deep midfield using elite vision, composure, and passing range.',
    validPositions: ['CDM', 'CM'],
    tacticalBias: { attackDepthShift: -0.04, widthShift: 0, defendDepthShift: -0.01, crossTendency: 0.9, shootTendency: 0.88, throughPassTendency: 1.35 },
  },
  defensive_midfielder: {
    id: 'defensive_midfielder',
    name: 'Defensive Midfielder',
    shortLabel: 'Destroyer CDM',
    description: 'Ball-winning anchor shielding the back four with tackling, interceptions, and strength.',
    validPositions: ['CDM', 'CM'],
    tacticalBias: { attackDepthShift: -0.05, widthShift: 0, defendDepthShift: -0.03, crossTendency: 0.75, shootTendency: 0.78, throughPassTendency: 0.95 },
  },
  box_to_box: {
    id: 'box_to_box',
    name: 'Box-to-Box Midfielder',
    shortLabel: 'Box-to-Box',
    description: 'Relentless two-way engine covering both penalty areas with high stamina and balance.',
    validPositions: ['CM', 'CDM', 'CAM'],
    tacticalBias: { attackDepthShift: 0.03, widthShift: 0.01, defendDepthShift: 0.01, crossTendency: 1.0, shootTendency: 1.12, throughPassTendency: 1.08 },
  },
  advanced_playmaker: {
    id: 'advanced_playmaker',
    name: 'Advanced Playmaker',
    shortLabel: 'No. 10 Playmaker',
    description: 'Operates between the lines creating chances with through balls, agility, and flair.',
    validPositions: ['CAM', 'CM', 'CF'],
    tacticalBias: { attackDepthShift: 0.04, widthShift: -0.02, defendDepthShift: 0.02, crossTendency: 0.95, shootTendency: 1.15, throughPassTendency: 1.38 },
  },
  poacher: {
    id: 'poacher',
    name: 'Poacher',
    shortLabel: 'Poacher',
    description: 'Lethal penalty-box finisher playing on the last defender’s shoulder for clinical chances.',
    validPositions: ['ST', 'CF'],
    tacticalBias: { attackDepthShift: 0.05, widthShift: 0, defendDepthShift: 0.02, crossTendency: 0.65, shootTendency: 1.32, throughPassTendency: 0.85 },
  },
  target_striker: {
    id: 'target_striker',
    name: 'Target Striker',
    shortLabel: 'Target Striker',
    description: 'Powerful focal point who dominates aerial duels, holds up play, and hammers strikes.',
    validPositions: ['ST', 'CF'],
    tacticalBias: { attackDepthShift: 0.02, widthShift: 0, defendDepthShift: 0, crossTendency: 0.7, shootTendency: 1.24, throughPassTendency: 0.92 },
  },
  complete_forward: {
    id: 'complete_forward',
    name: 'Complete Forward',
    shortLabel: 'Complete Forward',
    description: 'All-round attacker blending movement, link-up play, dribbling, and clinical finishing.',
    validPositions: ['ST', 'CF'],
    tacticalBias: { attackDepthShift: 0.02, widthShift: -0.01, defendDepthShift: 0.01, crossTendency: 0.9, shootTendency: 1.2, throughPassTendency: 1.15 },
  },
  sweeper_keeper: {
    id: 'sweeper_keeper',
    name: 'Sweeper Keeper',
    shortLabel: 'Sweeper Keeper',
    description: 'Modern goalkeeper quick off the line in 1v1s and composed distributing from the back.',
    validPositions: ['GK'],
    tacticalBias: { attackDepthShift: 0.02, widthShift: 0, defendDepthShift: 0.02, crossTendency: 1, shootTendency: 1, throughPassTendency: 1.1 },
  },
  shot_stopper: {
    id: 'shot_stopper',
    name: 'Shot-Stopper',
    shortLabel: 'Shot-Stopper',
    description: 'Commanding line keeper prioritizing reflexes, diving reach, and clean handling.',
    validPositions: ['GK'],
    tacticalBias: { attackDepthShift: 0, widthShift: 0, defendDepthShift: -0.01, crossTendency: 1, shootTendency: 1, throughPassTendency: 0.95 },
  },
};

/**
 * Position-specific overall weights summing to 1.00 for every outfield position.
 * Each position evaluates strictly the skills that define real-world effectiveness in that role.
 */
const OUTFIELD_POSITION_WEIGHTS: Record<
  Exclude<PositionCode, 'GK'>,
  Partial<Record<OutfieldAttributeKey, number>>
> = {
  CB: {
    defensiveAwareness: 0.17,
    tackling: 0.15,
    interceptions: 0.13,
    strength: 0.11,
    heading: 0.10,
    jumping: 0.08,
    sprintSpeed: 0.06,
    acceleration: 0.04,
    composure: 0.06,
    shortPassing: 0.05,
    reactions: 0.05,
  },
  LB: {
    sprintSpeed: 0.12,
    acceleration: 0.10,
    stamina: 0.11,
    crossing: 0.11,
    tackling: 0.12,
    defensiveAwareness: 0.11,
    interceptions: 0.09,
    dribbling: 0.07,
    shortPassing: 0.07,
    agility: 0.05,
    reactions: 0.05,
  },
  RB: {
    sprintSpeed: 0.12,
    acceleration: 0.10,
    stamina: 0.11,
    crossing: 0.11,
    tackling: 0.12,
    defensiveAwareness: 0.11,
    interceptions: 0.09,
    dribbling: 0.07,
    shortPassing: 0.07,
    agility: 0.05,
    reactions: 0.05,
  },
  LWB: {
    sprintSpeed: 0.13,
    acceleration: 0.11,
    stamina: 0.12,
    crossing: 0.13,
    dribbling: 0.10,
    tackling: 0.10,
    defensiveAwareness: 0.09,
    interceptions: 0.07,
    shortPassing: 0.08,
    agility: 0.07,
  },
  RWB: {
    sprintSpeed: 0.13,
    acceleration: 0.11,
    stamina: 0.12,
    crossing: 0.13,
    dribbling: 0.10,
    tackling: 0.10,
    defensiveAwareness: 0.09,
    interceptions: 0.07,
    shortPassing: 0.08,
    agility: 0.07,
  },
  CDM: {
    defensiveAwareness: 0.14,
    interceptions: 0.14,
    tackling: 0.13,
    shortPassing: 0.12,
    longPassing: 0.09,
    vision: 0.08,
    composure: 0.08,
    stamina: 0.08,
    strength: 0.07,
    ballControl: 0.07,
  },
  CM: {
    shortPassing: 0.15,
    longPassing: 0.11,
    vision: 0.13,
    ballControl: 0.11,
    dribbling: 0.09,
    stamina: 0.10,
    composure: 0.08,
    interceptions: 0.08,
    decisionMaking: 0.08,
    longShots: 0.07,
  },
  CAM: {
    vision: 0.15,
    throughPassing: 0.14,
    shortPassing: 0.12,
    dribbling: 0.13,
    ballControl: 0.11,
    agility: 0.08,
    finishing: 0.08,
    longShots: 0.07,
    composure: 0.07,
    longPassing: 0.05,
  },
  LM: {
    sprintSpeed: 0.13,
    acceleration: 0.12,
    dribbling: 0.14,
    ballControl: 0.11,
    crossing: 0.13,
    agility: 0.09,
    stamina: 0.09,
    shortPassing: 0.08,
    attackingPositioning: 0.06,
    finishing: 0.05,
  },
  RM: {
    sprintSpeed: 0.13,
    acceleration: 0.12,
    dribbling: 0.14,
    ballControl: 0.11,
    crossing: 0.13,
    agility: 0.09,
    stamina: 0.09,
    shortPassing: 0.08,
    attackingPositioning: 0.06,
    finishing: 0.05,
  },
  LW: {
    sprintSpeed: 0.14,
    acceleration: 0.13,
    dribbling: 0.15,
    ballControl: 0.11,
    crossing: 0.11,
    agility: 0.09,
    finishing: 0.11,
    attackingPositioning: 0.09,
    stamina: 0.07,
  },
  RW: {
    sprintSpeed: 0.14,
    acceleration: 0.13,
    dribbling: 0.15,
    ballControl: 0.11,
    crossing: 0.11,
    agility: 0.09,
    finishing: 0.11,
    attackingPositioning: 0.09,
    stamina: 0.07,
  },
  ST: {
    finishing: 0.21,
    shotPower: 0.11,
    attackingPositioning: 0.15,
    composure: 0.11,
    sprintSpeed: 0.09,
    acceleration: 0.08,
    heading: 0.07,
    jumping: 0.05,
    ballControl: 0.08,
    strength: 0.05,
  },
  CF: {
    ballControl: 0.13,
    vision: 0.12,
    finishing: 0.16,
    shortPassing: 0.11,
    dribbling: 0.12,
    composure: 0.10,
    attackingPositioning: 0.11,
    strength: 0.07,
    longShots: 0.08,
  },
};

/**
 * Goalkeeper overall weights (100% goalkeeper attributes, summing to 1.00).
 */
const GK_OVERALL_WEIGHTS: Record<GoalkeeperAttributeKey, number> = {
  diving: 0.17,
  reflexes: 0.18,
  handling: 0.14,
  positioning: 0.16,
  oneOnOne: 0.10,
  aerialAbility: 0.07,
  kicking: 0.05,
  distribution: 0.05,
  reactions: 0.05,
  communication: 0.03,
};

/**
 * Calculates a goalkeeper's overall rating strictly from their 10 dedicated GK attributes.
 */
export function calculateGoalkeeperDetailedOverall(
  attrs: Omit<GoalkeeperDetailedAttributes, 'kind'>
): number {
  let score = 0;
  for (const key of GOALKEEPER_ATTRIBUTE_KEYS) {
    score += attrs[key] * GK_OVERALL_WEIGHTS[key];
  }
  return clampRating(score);
}

/**
 * Calculates a player's position-specific overall rating directly from their detailed attributes.
 * Works for primary positions AND secondary positions without using a single universal formula.
 */
export function calculatePositionOverall(
  pos: PositionCode,
  detailed: DetailedPlayerAttributes
): number {
  if (pos === 'GK') {
    if (detailed.kind === 'goalkeeper') {
      return calculateGoalkeeperDetailedOverall(detailed);
    }
    // Outfield player forced in goal: heavy natural penalty based only on reflexes/jumping/agility
    return clampRating(
      detailed.reactions * 0.3 + detailed.jumping * 0.25 + detailed.agility * 0.25 + detailed.composure * 0.2 - 32
    );
  }

  if (detailed.kind === 'goalkeeper') {
    // Goalkeeper played outfield: heavy penalty derived from kicking/distribution/reactions
    return clampRating(
      detailed.kicking * 0.3 + detailed.distribution * 0.3 + detailed.reactions * 0.2 + detailed.positioning * 0.2 - 28
    );
  }

  const weights = OUTFIELD_POSITION_WEIGHTS[pos];
  let weightedSum = 0;
  let totalWeight = 0;
  for (const [key, weight] of Object.entries(weights) as Array<[OutfieldAttributeKey, number]>) {
    weightedSum += detailed[key] * weight;
    totalWeight += weight;
  }
  return clampRating(totalWeight > 0 ? weightedSum / totalWeight : 70);
}

/**
 * Derives the 6-stat card summary from the full detailed attributes so HUD/cards and detailed sheets stay 100% consistent.
 */
export function deriveSummaryAttributes(detailed: DetailedPlayerAttributes): PlayerAttributes {
  if (detailed.kind === 'goalkeeper') {
    const gkSummary: GoalkeeperAttributes = {
      kind: 'goalkeeper',
      diving: clampRating(detailed.diving),
      handling: clampRating(detailed.handling),
      reflexes: clampRating(detailed.reflexes * 0.78 + detailed.reactions * 0.22),
      positioning: clampRating(detailed.positioning * 0.75 + detailed.oneOnOne * 0.25),
      distribution: clampRating(detailed.distribution * 0.58 + detailed.kicking * 0.42),
      physicality: clampRating(detailed.aerialAbility * 0.65 + detailed.communication * 0.35),
    };
    return gkSummary;
  }

  const outSummary: OutfieldAttributes = {
    kind: 'outfield',
    pace: clampRating(detailed.sprintSpeed * 0.55 + detailed.acceleration * 0.45),
    shooting: clampRating(
      detailed.finishing * 0.36 +
        detailed.shotPower * 0.20 +
        detailed.longShots * 0.18 +
        detailed.attackingPositioning * 0.16 +
        detailed.heading * 0.10
    ),
    passing: clampRating(
      detailed.shortPassing * 0.30 +
        detailed.longPassing * 0.18 +
        detailed.vision * 0.22 +
        detailed.throughPassing * 0.14 +
        detailed.crossing * 0.16
    ),
    dribbling: clampRating(
      detailed.dribbling * 0.34 +
        detailed.ballControl * 0.28 +
        detailed.agility * 0.20 +
        detailed.reactions * 0.10 +
        detailed.composure * 0.08
    ),
    defending: clampRating(
      detailed.defensiveAwareness * 0.34 +
        detailed.tackling * 0.28 +
        detailed.interceptions * 0.24 +
        detailed.slidingTackle * 0.14
    ),
    physicality: clampRating(
      detailed.stamina * 0.34 +
        detailed.strength * 0.32 +
        detailed.jumping * 0.18 +
        detailed.balance * 0.16
    ),
  };
  return outSummary;
}

type RoleStatTilt = Partial<Record<OutfieldAttributeKey | GoalkeeperAttributeKey, number>>;

const ROLE_STAT_TILTS: Record<PlayerRoleId, RoleStatTilt> = {
  fast_winger: { sprintSpeed: 6, acceleration: 6, crossing: 3, stamina: 3, vision: -3, throughPassing: -2 },
  creative_winger: { vision: 6, crossing: 6, shortPassing: 5, throughPassing: 5, dribbling: 3, sprintSpeed: -3, finishing: -2 },
  inverted_winger: { finishing: 6, longShots: 5, dribbling: 4, agility: 4, attackingPositioning: 4, crossing: -4 },
  defensive_fullback: { defensiveAwareness: 6, tackling: 6, strength: 5, interceptions: 4, slidingTackle: 4, crossing: -5, dribbling: -4 },
  attacking_fullback: { sprintSpeed: 5, acceleration: 5, crossing: 6, stamina: 5, dribbling: 4, agility: 3, defensiveAwareness: -3, strength: -3 },
  ball_playing_cb: { shortPassing: 7, longPassing: 8, vision: 6, composure: 5, ballControl: 5, strength: -2, heading: -2 },
  defensive_cb: { strength: 6, heading: 6, jumping: 5, tackling: 4, defensiveAwareness: 4, slidingTackle: 4, longPassing: -5, dribbling: -4 },
  deep_lying_playmaker: { vision: 7, longPassing: 8, shortPassing: 6, throughPassing: 6, composure: 6, decisionMaking: 5, strength: -4, slidingTackle: -4 },
  defensive_midfielder: { defensiveAwareness: 6, tackling: 6, interceptions: 5, strength: 6, slidingTackle: 5, stamina: 4, finishing: -4, longShots: -3 },
  box_to_box: { stamina: 7, acceleration: 3, sprintSpeed: 3, attackingPositioning: 4, tackling: 3, interceptions: 3, longShots: 3 },
  advanced_playmaker: { vision: 7, throughPassing: 7, dribbling: 5, agility: 5, ballControl: 5, composure: 4, strength: -5, tackling: -5 },
  poacher: { finishing: 7, attackingPositioning: 7, reactions: 6, acceleration: 5, composure: 4, shortPassing: -5, vision: -5, strength: -3 },
  target_striker: { strength: 8, heading: 8, jumping: 7, shotPower: 6, balance: 4, sprintSpeed: -5, agility: -6, dribbling: -4 },
  complete_forward: { ballControl: 5, shortPassing: 5, vision: 4, dribbling: 4, finishing: 3, strength: 3, composure: 3 },
  sweeper_keeper: { distribution: 7, kicking: 6, oneOnOne: 6, reactions: 4, positioning: 3, handling: -2 },
  shot_stopper: { reflexes: 6, diving: 6, handling: 5, aerialAbility: 4, distribution: -4, kicking: -3 },
};

/**
 * Curated real-world player role assignments for well-known stars across all 12 leagues so signature identities
 * shine authentically alongside deterministic role assignment across all 3,700+ players.
 */
const SIGNATURE_PLAYER_ROLES: Record<string, PlayerRoleId> = {
  'bukayo saka': 'inverted_winger',
  'mohamed salah': 'inverted_winger',
  'lamine yamal': 'creative_winger',
  'michael olise': 'creative_winger',
  'lionel messi': 'creative_winger',
  'vinícius júnior': 'fast_winger',
  'raphael leão': 'fast_winger',
  'rafael leão': 'fast_winger',
  'ousmane dembélé': 'creative_winger',
  'khvicha kvaratskhelia': 'creative_winger',
  'bradley barcola': 'fast_winger',
  'désiré doué': 'creative_winger',
  'luis díaz': 'fast_winger',
  'raphinha': 'inverted_winger',
  'christian pulisic': 'inverted_winger',
  'son heung-min': 'inverted_winger',
  'heung-min son': 'inverted_winger',
  'denis bouanga': 'fast_winger',
  'moussa diaby': 'fast_winger',
  'sadio mané': 'inverted_winger',
  'leroy sané': 'inverted_winger',
  'nicolas jackson': 'fast_winger',
  'nico williams': 'fast_winger',
  'erling haaland': 'poacher',
  'kylian mbappé': 'complete_forward',
  'harry kane': 'complete_forward',
  'robert lewandowski': 'poacher',
  'viktor gyökeres': 'complete_forward',
  'lautaro martínez': 'poacher',
  'julián álvarez': 'complete_forward',
  'victor osimhen': 'target_striker',
  'serhou guirassy': 'target_striker',
  'alexander isak': 'complete_forward',
  'cristiano ronaldo': 'poacher',
  'karim benzema': 'complete_forward',
  'ivan toney': 'target_striker',
  'vangelis pavlidis': 'poacher',
  'dušan vlahović': 'target_striker',
  'romelu lukaku': 'target_striker',
  'martin ødegaard': 'advanced_playmaker',
  'jude bellingham': 'box_to_box',
  'florian wirtz': 'advanced_playmaker',
  'jamal musiala': 'advanced_playmaker',
  'cole palmer': 'advanced_playmaker',
  'bruno fernandes': 'advanced_playmaker',
  'pedri': 'advanced_playmaker',
  'riqui puig': 'advanced_playmaker',
  'pedro gonçalves': 'advanced_playmaker',
  'scott mctominay': 'box_to_box',
  'sergej milinković-savić': 'box_to_box',
  'rodrigo de paul': 'box_to_box',
  'rodri': 'deep_lying_playmaker',
  'martín zubimendi': 'deep_lying_playmaker',
  'hakan çalhanoğlu': 'deep_lying_playmaker',
  'rúben neves': 'deep_lying_playmaker',
  'declan rice': 'defensive_midfielder',
  'aurélien tchouaméni': 'defensive_midfielder',
  'moisés caicedo': 'defensive_midfielder',
  'n’golo kanté': 'defensive_midfielder',
  "n'golo kanté": 'defensive_midfielder',
  'federico valverde': 'box_to_box',
  'nicolò barella': 'box_to_box',
  'joão neves': 'box_to_box',
  'vitinha': 'deep_lying_playmaker',
  'joshua kimmich': 'deep_lying_playmaker',
  'william saliba': 'ball_playing_cb',
  'virgil van dijk': 'ball_playing_cb',
  'alessandro bastoni': 'ball_playing_cb',
  'nico schlotterbeck': 'ball_playing_cb',
  'pau cubarsí': 'ball_playing_cb',
  'gabriel magalhães': 'defensive_cb',
  'bremer': 'defensive_cb',
  'jonathan tah': 'defensive_cb',
  'dayot upamecano': 'defensive_cb',
  'antonio rüdiger': 'defensive_cb',
  'rúben dias': 'defensive_cb',
  'achraf hakimi': 'attacking_fullback',
  'joão cancelo': 'attacking_fullback',
  'trent alexander-arnold': 'attacking_fullback',
  'alphonso davies': 'attacking_fullback',
  'theo hernández': 'attacking_fullback',
  'théo hernandez': 'attacking_fullback',
  'jeremie frimpong': 'attacking_fullback',
  'nuno mendes': 'attacking_fullback',
  'jurriën timber': 'defensive_fullback',
  'jules koundé': 'defensive_fullback',
  'david raya': 'sweeper_keeper',
  'alisson becker': 'sweeper_keeper',
  'diogo costa': 'sweeper_keeper',
  'marc-andré ter stegen': 'sweeper_keeper',
  'manuel neuer': 'sweeper_keeper',
  'mike maignan': 'sweeper_keeper',
  'thibaut courtois': 'shot_stopper',
  'gianluigi donnarumma': 'shot_stopper',
  'jan oblak': 'shot_stopper',
  'gregor kobel': 'shot_stopper',
  'yassine bounou': 'shot_stopper',
  'emiliano martínez': 'shot_stopper',
};

export function assignPlayerRole(
  pos: PositionCode,
  seed: number,
  preferredFoot: PreferredFoot,
  fullName?: string
): PlayerRoleId {
  if (fullName) {
    const key = fullName.trim().toLowerCase();
    const mapped = SIGNATURE_PLAYER_ROLES[key];
    if (mapped && PLAYER_ROLES[mapped].validPositions.includes(pos)) {
      return mapped;
    }
  }

  switch (pos) {
    case 'GK':
      return seed % 5 < 2 ? 'sweeper_keeper' : 'shot_stopper';
    case 'CB':
      return seed % 5 < 2 ? 'ball_playing_cb' : 'defensive_cb';
    case 'LB':
    case 'RB':
      return seed % 5 < 3 ? 'attacking_fullback' : 'defensive_fullback';
    case 'LWB':
    case 'RWB':
      return seed % 6 < 5 ? 'attacking_fullback' : 'defensive_fullback';
    case 'CDM':
      return seed % 5 < 2 ? 'deep_lying_playmaker' : 'defensive_midfielder';
    case 'CM': {
      const mod = seed % 6;
      if (mod < 3) return 'box_to_box';
      if (mod < 5) return 'deep_lying_playmaker';
      return 'advanced_playmaker';
    }
    case 'CAM':
      return seed % 5 < 4 ? 'advanced_playmaker' : 'box_to_box';
    case 'LW':
    case 'LM':
      if (preferredFoot === 'Right' && seed % 3 !== 0) return 'inverted_winger';
      return seed % 2 === 0 ? 'fast_winger' : 'creative_winger';
    case 'RW':
    case 'RM':
      if (preferredFoot === 'Left' && seed % 3 !== 0) return 'inverted_winger';
      return seed % 2 === 0 ? 'fast_winger' : 'creative_winger';
    case 'CF':
      return seed % 4 === 0 ? 'advanced_playmaker' : 'complete_forward';
    case 'ST':
    default: {
      const mod = seed % 6;
      if (mod < 2) return 'poacher';
      if (mod < 4) return 'complete_forward';
      return 'target_striker';
    }
  }
}

export type DetailedStatOverrides = Partial<
  Omit<OutfieldAttributes, 'kind'> &
    Omit<GoalkeeperAttributes, 'kind'> &
    Omit<OutfieldDetailedAttributes, 'kind'> &
    Omit<GoalkeeperDetailedAttributes, 'kind'>
>;

/**
 * Generates a rich, individualized 1–99 detailed attribute profile + role + derived 6-stat summary
 * + authentic position-weighted overall & secondary position ratings.
 */
export function buildDetailedPlayerProfile(
  pos: PositionCode,
  targetOvr: number,
  seed: number,
  preferredFoot: PreferredFoot = 'Right',
  secondaryPositions: readonly PositionCode[] = [],
  overrides?: DetailedStatOverrides,
  fullName?: string
): {
  overall: number;
  role: PlayerRoleId;
  attributes: PlayerAttributes;
  detailedAttributes: DetailedPlayerAttributes;
  secondaryRatings: Partial<Record<PositionCode, number>>;
} {
  const jitter = (idx: number, spread = 4): number => {
    const h = Math.sin(seed * 12.9898 + idx * 78.233) * 43758.5453;
    const frac = h - Math.floor(h);
    return Math.round((frac * 2 - 1) * spread);
  };

  const role = assignPlayerRole(pos, seed, preferredFoot, fullName);
  const roleTilt = ROLE_STAT_TILTS[role] ?? {};

  if (pos === 'GK') {
    const lockedGk = new Set<GoalkeeperAttributeKey>();
    const t = (key: GoalkeeperAttributeKey, baseOffset: number, jIdx: number, spread = 4): number => {
      const explicit = overrides?.[key];
      if (explicit !== undefined) {
        lockedGk.add(key);
        return clampRating(explicit);
      }
      // Support legacy summary override mapping (distribution/physicality)
      if (key === 'kicking' && overrides?.distribution !== undefined) {
        lockedGk.add(key);
        return clampRating(overrides.distribution + jitter(jIdx, 3));
      }
      if (key === 'aerialAbility' && overrides?.physicality !== undefined) {
        lockedGk.add(key);
        return clampRating(overrides.physicality + jitter(jIdx, 3));
      }
      const bias = roleTilt[key] ?? 0;
      return clampRating(targetOvr + baseOffset + bias + jitter(jIdx, spread));
    };

    const rawGk: Omit<GoalkeeperDetailedAttributes, 'kind'> = {
      diving: t('diving', 1, 1, 4),
      reflexes: t('reflexes', 2, 2, 4),
      handling: t('handling', -1, 3, 4),
      positioning: t('positioning', 0, 4, 4),
      oneOnOne: t('oneOnOne', -1, 5, 4),
      aerialAbility: t('aerialAbility', -2, 6, 5),
      kicking: t('kicking', -4, 7, 5),
      distribution: t('distribution', -4, 8, 5),
      reactions: t('reactions', 0, 9, 4),
      communication: t('communication', -2, 10, 5),
    };

    // Iteratively calibrate unlocked GK attributes so position-weighted overall matches targetOvr cleanly
    const clampedTarget = clampRating(targetOvr);
    const adjustableGkKeys = GOALKEEPER_ATTRIBUTE_KEYS.filter((k) => !lockedGk.has(k));
    const gkTargets = adjustableGkKeys.length > 0 ? adjustableGkKeys : GOALKEEPER_ATTRIBUTE_KEYS;
    for (let iter = 0; iter < 10; iter++) {
      const current = calculateGoalkeeperDetailedOverall(rawGk);
      const delta = clampedTarget - current;
      if (delta === 0) break;
      const step = Math.abs(delta) >= 2 ? delta : Math.sign(delta);
      let changed = false;
      for (const k of gkTargets) {
        const next = clampRating(rawGk[k] + step);
        if (next !== rawGk[k]) {
          rawGk[k] = next;
          changed = true;
        }
      }
      if (!changed) break;
    }

    const detailedAttributes: GoalkeeperDetailedAttributes = { kind: 'goalkeeper', ...rawGk };
    const overall = calculateGoalkeeperDetailedOverall(rawGk);
    const attributes = deriveSummaryAttributes(detailedAttributes);
    return {
      overall,
      role,
      attributes,
      detailedAttributes,
      secondaryRatings: {},
    };
  }

  // Position-authentic baseline offsets for all 26 outfield attributes
  const baseOffsets: Record<OutfieldAttributeKey, number> = (() => {
    switch (pos) {
      case 'CB':
        return {
          acceleration: -9, sprintSpeed: -6, agility: -15, stamina: -2, strength: 5, jumping: 4, balance: -8,
          ballControl: -10, dribbling: -17, shortPassing: -6, longPassing: -10, throughPassing: -18, crossing: -24,
          finishing: -34, shotPower: -16, longShots: -30, heading: 5, tackling: 5, slidingTackle: 4,
          vision: -12, composure: 1, attackingPositioning: -28, defensiveAwareness: 5, interceptions: 4, reactions: 0, decisionMaking: 0,
        };
      case 'LB':
      case 'RB':
        return {
          acceleration: 3, sprintSpeed: 3, agility: 0, stamina: 4, strength: -4, jumping: -4, balance: 0,
          ballControl: -2, dribbling: -3, shortPassing: -2, longPassing: -6, throughPassing: -9, crossing: 2,
          finishing: -24, shotPower: -12, longShots: -19, heading: -11, tackling: 1, slidingTackle: 1,
          vision: -5, composure: -2, attackingPositioning: -9, defensiveAwareness: 0, interceptions: 1, reactions: 0, decisionMaking: -1,
        };
      case 'LWB':
      case 'RWB':
        return {
          acceleration: 5, sprintSpeed: 5, agility: 2, stamina: 6, strength: -6, jumping: -6, balance: 1,
          ballControl: 0, dribbling: 1, shortPassing: 0, longPassing: -4, throughPassing: -6, crossing: 4,
          finishing: -18, shotPower: -9, longShots: -14, heading: -14, tackling: -2, slidingTackle: -2,
          vision: -2, composure: -1, attackingPositioning: -4, defensiveAwareness: -3, interceptions: -1, reactions: 0, decisionMaking: 0,
        };
      case 'CDM':
        return {
          acceleration: -7, sprintSpeed: -6, agility: -6, stamina: 4, strength: 3, jumping: -2, balance: -2,
          ballControl: 1, dribbling: -4, shortPassing: 3, longPassing: 2, throughPassing: -2, crossing: -12,
          finishing: -19, shotPower: -5, longShots: -9, heading: -5, tackling: 4, slidingTackle: 2,
          vision: 2, composure: 3, attackingPositioning: -11, defensiveAwareness: 4, interceptions: 4, reactions: 2, decisionMaking: 3,
        };
      case 'CM':
        return {
          acceleration: -3, sprintSpeed: -4, agility: 0, stamina: 4, strength: -3, jumping: -7, balance: 1,
          ballControl: 3, dribbling: 1, shortPassing: 4, longPassing: 3, throughPassing: 2, crossing: -5,
          finishing: -10, shotPower: -4, longShots: -3, heading: -12, tackling: -4, slidingTackle: -7,
          vision: 4, composure: 3, attackingPositioning: -3, defensiveAwareness: -5, interceptions: -1, reactions: 2, decisionMaking: 3,
        };
      case 'CAM':
        return {
          acceleration: 0, sprintSpeed: -2, agility: 5, stamina: -1, strength: -12, jumping: -14, balance: 4,
          ballControl: 5, dribbling: 5, shortPassing: 4, longPassing: 1, throughPassing: 6, crossing: -2,
          finishing: 0, shotPower: -3, longShots: 2, heading: -19, tackling: -24, slidingTackle: -28,
          vision: 6, composure: 3, attackingPositioning: 2, defensiveAwareness: -24, interceptions: -18, reactions: 3, decisionMaking: 4,
        };
      case 'LM':
      case 'RM':
        return {
          acceleration: 5, sprintSpeed: 5, agility: 4, stamina: 3, strength: -10, jumping: -12, balance: 3,
          ballControl: 2, dribbling: 4, shortPassing: 1, longPassing: -4, throughPassing: -2, crossing: 4,
          finishing: -6, shotPower: -5, longShots: -6, heading: -18, tackling: -18, slidingTackle: -21,
          vision: 0, composure: -1, attackingPositioning: 0, defensiveAwareness: -17, interceptions: -14, reactions: 1, decisionMaking: 0,
        };
      case 'LW':
      case 'RW':
        return {
          acceleration: 6, sprintSpeed: 6, agility: 6, stamina: 0, strength: -13, jumping: -14, balance: 4,
          ballControl: 4, dribbling: 6, shortPassing: -1, longPassing: -8, throughPassing: -2, crossing: 2,
          finishing: 1, shotPower: -2, longShots: -2, heading: -19, tackling: -31, slidingTackle: -34,
          vision: 0, composure: 0, attackingPositioning: 3, defensiveAwareness: -32, interceptions: -27, reactions: 2, decisionMaking: 1,
        };
      case 'CF':
        return {
          acceleration: 2, sprintSpeed: 1, agility: 3, stamina: -2, strength: -4, jumping: -6, balance: 2,
          ballControl: 4, dribbling: 4, shortPassing: 2, longPassing: -7, throughPassing: 2, crossing: -8,
          finishing: 4, shotPower: 2, longShots: 2, heading: -4, tackling: -32, slidingTackle: -35,
          vision: 3, composure: 3, attackingPositioning: 4, defensiveAwareness: -32, interceptions: -26, reactions: 3, decisionMaking: 3,
        };
      case 'ST':
      default:
        return {
          acceleration: 2, sprintSpeed: 2, agility: -2, stamina: -3, strength: 1, jumping: 1, balance: -2,
          ballControl: 1, dribbling: -2, shortPassing: -8, longPassing: -17, throughPassing: -11, crossing: -17,
          finishing: 5, shotPower: 4, longShots: -2, heading: 3, tackling: -36, slidingTackle: -39,
          vision: -8, composure: 3, attackingPositioning: 5, defensiveAwareness: -35, interceptions: -31, reactions: 4, decisionMaking: 1,
        };
    }
  })();

  // Map legacy summary overrides (e.g. pace, shooting, passing, dribbling, defending, physicality) onto detailed stats cleanly
  const summaryOverrideFor = (key: OutfieldAttributeKey): number | undefined => {
    if (!overrides) return undefined;
    const direct = overrides[key];
    if (direct !== undefined) return direct;
    if ((key === 'acceleration' || key === 'sprintSpeed') && overrides.pace !== undefined) return overrides.pace;
    if ((key === 'finishing' || key === 'shotPower' || key === 'longShots' || key === 'attackingPositioning') && overrides.shooting !== undefined) return overrides.shooting;
    if ((key === 'shortPassing' || key === 'longPassing' || key === 'throughPassing' || key === 'crossing' || key === 'vision') && overrides.passing !== undefined) return overrides.passing;
    if ((key === 'dribbling' || key === 'ballControl' || key === 'agility') && overrides.dribbling !== undefined) return overrides.dribbling;
    if ((key === 'defensiveAwareness' || key === 'tackling' || key === 'slidingTackle' || key === 'interceptions') && overrides.defending !== undefined) return overrides.defending;
    if ((key === 'stamina' || key === 'strength' || key === 'jumping' || key === 'balance') && overrides.physicality !== undefined) return overrides.physicality;
    return undefined;
  };

  const keys = Object.keys(baseOffsets) as OutfieldAttributeKey[];
  const raw = {} as Omit<OutfieldDetailedAttributes, 'kind'>;
  const lockedOutfield = new Set<OutfieldAttributeKey>();
  keys.forEach((key, i) => {
    const ov = summaryOverrideFor(key);
    const bias = roleTilt[key] ?? 0;
    if (ov !== undefined) {
      lockedOutfield.add(key);
      raw[key] = clampRating(overrides?.[key] !== undefined ? ov : ov + jitter(i + 1, 2));
    } else {
      raw[key] = clampRating(targetOvr + baseOffsets[key] + bias + jitter(i + 1, 4));
    }
  });

  // Iteratively calibrate unlocked position-weighted attributes so calculatePositionOverall(pos, detailed)
  // faithfully matches targetOvr without upward drift while preserving explicit overrides & positional weaknesses.
  const clampedTarget = clampRating(targetOvr);
  const weightEntries = Object.entries(OUTFIELD_POSITION_WEIGHTS[pos]) as Array<[OutfieldAttributeKey, number]>;
  const unlockedWeighted = weightEntries
    .filter(([k]) => !lockedOutfield.has(k))
    .sort((a, b) => b[1] - a[1]);
  const allWeightedSorted = [...weightEntries].sort((a, b) => b[1] - a[1]);
  const calibrationPool = unlockedWeighted.length >= 2 ? unlockedWeighted : allWeightedSorted;

  for (let iter = 0; iter < 12; iter++) {
    const probe: OutfieldDetailedAttributes = { kind: 'outfield', ...raw };
    const current = calculatePositionOverall(pos, probe);
    const delta = clampedTarget - current;
    if (delta === 0) break;

    const poolWeightSum = calibrationPool.reduce((sum, [, w]) => sum + w, 0);
    const scaledDelta =
      Math.abs(delta) >= 2 && poolWeightSum > 0.25
        ? Math.round(delta / Math.max(0.55, poolWeightSum))
        : Math.sign(delta);
    const step = scaledDelta === 0 ? Math.sign(delta) : Math.max(-6, Math.min(6, scaledDelta));

    let changed = false;
    for (const [k] of calibrationPool) {
      const next = clampRating(raw[k] + step);
      if (next !== raw[k]) {
        raw[k] = next;
        changed = true;
      }
      // If we are making a 1-point micro-step, re-check after each key so we hit exact target cleanly
      if (Math.abs(delta) === 1) {
        const mid = calculatePositionOverall(pos, { kind: 'outfield', ...raw });
        if (mid === clampedTarget) break;
      }
    }
    if (!changed) break;
  }

  const detailedAttributes: OutfieldDetailedAttributes = { kind: 'outfield', ...raw };
  const overall = calculatePositionOverall(pos, detailedAttributes);
  const attributes = deriveSummaryAttributes(detailedAttributes);

  // Calculate separate authentic ratings for every secondary position
  const secondaryRatings: Partial<Record<PositionCode, number>> = {};
  for (const secPos of secondaryPositions) {
    if (secPos !== pos) {
      secondaryRatings[secPos] = calculatePositionOverall(secPos, detailedAttributes);
    }
  }

  return {
    overall,
    role,
    attributes,
    detailedAttributes,
    secondaryRatings,
  };
}

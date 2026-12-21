import type { PlayerRole, TeamId } from './types';

// Pitch geometry in world units (full-size 11v11 FIFA-proportioned 105m x 68m field at 30 px/m, ~1.544:1)
export const PITCH_W = 3150;
export const PITCH_H = 2040;
export const PITCH_HALF_W = PITCH_W / 2;
export const PITCH_HALF_H = PITCH_H / 2;

export const GOAL_WIDTH = 248;
export const GOAL_HALF_WIDTH = GOAL_WIDTH / 2;
export const GOAL_TOP = PITCH_HALF_H - GOAL_HALF_WIDTH;
export const GOAL_BOTTOM = PITCH_HALF_H + GOAL_HALF_WIDTH;
export const GOAL_DEPTH = 72;
export const GOAL_HEIGHT = 76; // visual crossbar height in world Z
export const GOAL_POST_RADIUS = 5; // cylindrical goalpost & crossbar radius (shared by 3D renderer & physics)

export const PENALTY_BOX_W = 495; // 16.5m * 30
export const PENALTY_BOX_H = 910; // proportional penalty area width preserving spacious flanks
export const SIX_YARD_W = 165; // 5.5m * 30
export const SIX_YARD_H = 436;
export const CENTER_CIRCLE_R = 265;
export const PENALTY_SPOT_DIST = 330; // 11m * 30
export const PENALTY_ARC_R = 216;
export const CORNER_ARC_R = 42;

// Entity radii
export const PLAYER_RADIUS = 16;
export const BALL_RADIUS = 8.5;
export const GK_REACH = 48;

// Movement & stamina constants (balanced football tempo scaled smoothly for 3150x2040 pitch)
export const PLAYER_WALK_SPEED = 108;
export const PLAYER_BASE_SPEED = 206;
export const PLAYER_SPRINT_SPEED = 294;
export const PLAYER_DRIBBLE_FACTOR = 0.87;
export const PLAYER_ACCEL = 700;
export const PLAYER_DECEL = 630;
export const GK_SPEED = 232;
export const GK_DIVE_SPEED = 350;
export const GK_DIVE_DURATION = 0.42;
export const GK_DIVE_RECOVERY = 0.34;
export const GK_DIVE_COOLDOWN = 0.72;

export const STAMINA_DRAIN_PER_SEC = 6.2;
export const STAMINA_JOG_DRAIN_PER_SEC = 0.42;
export const STAMINA_SPRINT_WEAR_PER_SEC = 0.58;
export const STAMINA_JOG_WEAR_PER_SEC = 0.045;
export const STAMINA_REGEN_PER_SEC = 5.4;
export const STAMINA_HALFTIME_RECOVERY = 18;
export const STAMINA_HALFTIME_WEAR_RECOVERY = 12;
export const STAMINA_MIN_TO_SPRINT = 8;

// Ball physics constants (gradual turf deceleration + crisp aerial carry across 3150x2040 pitch)
export const BALL_GRASS_FRICTION = 0.62; // gradual realistic grass roll resistance for larger field
export const BALL_LOW_SPEED_DRAG = 30; // gentle low-speed rolling stop below 150 px/s
export const BALL_AIR_DRAG = 0.21;
export const BALL_GRAVITY = 720;
export const BALL_BOUNCE_RESTITUTION = 0.54;
export const BALL_WALL_RESTITUTION = 0.54;

// Distinct kick speed profiles scaled cleanly for 3150x2040 pitch (Short Pass < Long Pass < Shot)
export const PASS_SPEED_MIN = 530;
export const PASS_SPEED_MAX = 780;
export const LONG_PASS_SPEED_MIN = 740;
export const LONG_PASS_SPEED_MAX = 1020;
export const LOFTED_PASS_SPEED_MIN = 520;
export const LOFTED_PASS_SPEED_MAX = 870;
export const THROUGH_SPEED_MIN = 590;
export const THROUGH_SPEED_MAX = 990;
export const CROSS_SPEED_MIN = 600;
export const CROSS_SPEED_MAX = 960;
export const SHOT_SPEED_MIN = 820;
export const SHOT_SPEED_MAX = 1280;
export const CLEARANCE_SPEED_MIN = 860;
export const CLEARANCE_SPEED_MAX = 1180;
export const GK_THROW_SPEED_MIN = 490;
export const GK_THROW_SPEED_MAX = 760;
export const GK_LOB_SPEED_MIN = 560;
export const GK_LOB_SPEED_MAX = 900;
export const GK_KICK_SPEED_MIN = 830;
export const GK_KICK_SPEED_MAX = 1170;

// Aerial height reach thresholds (world Z)
export const GROUND_TRAP_MAX_Z = 22;
export const AERIAL_HEADER_MAX_Z = 58;
export const GK_AERIAL_REACH_Z = 68;

// Slide tackle tuning (directional commitment, realistic recovery & anti-spam cooldown)
export const TACKLE_DURATION = 0.36;
export const TACKLE_COOLDOWN = 1.25;
export const TACKLE_RECOVERY_DURATION = 0.48;
export const TACKLE_SPEED = 385;
export const TACKLE_RANGE = 44;
export const STUN_DURATION = 0.48;

// Match timing defaults
export const DEFAULT_HALF_DURATION_SEC = 60; // 1 min real-time per half = 45 football mins
export const KICKOFF_DELAY_SEC = 1.05;
export const GOAL_CELEBRATION_SELECT_WINDOW_SEC = 6.0; // 5-8s interactive selection window
export const GOAL_CELEBRATION_ACTION_SEC = 3.25; // full signature celebration performance
export const GOAL_CELEBRATION_SEC = 3.25;

export const PARTICLE_POOL_SIZE = 120;

export const TEAM_META: Record<
  TeamId,
  {
    code: string;
    name: string;
    jersey: string;
    jerseyShade: string;
    shorts: string;
    socks: string;
    accent: string;
  }
> = {
  blue: {
    code: 'BLU',
    name: 'Azure United',
    jersey: '#59baf0',
    jerseyShade: '#3593cc',
    shorts: '#f4f7fb',
    socks: '#4eaee6',
    accent: '#38bdf8',
  },
  red: {
    code: 'RED',
    name: 'Crimson FC',
    jersey: '#c8232c',
    jerseyShade: '#96151d',
    shorts: '#b51c25',
    socks: '#b81d26',
    accent: '#ef4444',
  },
};

export interface RosterSlot {
  role: PlayerRole;
  number: number;
  name: string;
  hairColor: string;
  skinTone: string;
  // Normalized anchor on home side (Blue attacks right, Red mirrors)
  normX: number;
  normY: number;
}

// 11-Player 4-3-3 Formation: 1 GK, 4 DEF (LB, LCB, RCB, RB), 3 MID (CDM, CM, CAM), 3 ATT (LW, ST, RW)
export const BLUE_ROSTER: RosterSlot[] = [
  { role: 'GK', number: 1, name: 'Mercer', hairColor: '#3b2b20', skinTone: '#e8bc96', normX: 0.04, normY: 0.5 },
  { role: 'LB', number: 3, name: 'Alver', hairColor: '#251d18', skinTone: '#d9a47c', normX: 0.21, normY: 0.16 },
  { role: 'LCB', number: 4, name: 'Kade', hairColor: '#1f1a17', skinTone: '#b87d56', normX: 0.18, normY: 0.39 },
  { role: 'RCB', number: 5, name: 'Thorne', hairColor: '#5c3c24', skinTone: '#ecc4a0', normX: 0.18, normY: 0.61 },
  { role: 'RB', number: 2, name: 'Lind', hairColor: '#b9823c', skinTone: '#f2caa8', normX: 0.21, normY: 0.84 },
  { role: 'CDM', number: 6, name: 'Orlov', hairColor: '#2d241f', skinTone: '#e8be98', normX: 0.32, normY: 0.5 },
  { role: 'CM', number: 8, name: 'Vance', hairColor: '#c98a3b', skinTone: '#f1c9a5', normX: 0.37, normY: 0.31 },
  { role: 'CAM', number: 17, name: 'Solis', hairColor: '#d99e46', skinTone: '#f2caa8', normX: 0.39, normY: 0.69 },
  { role: 'LW', number: 11, name: 'Fenix', hairColor: '#1a1715', skinTone: '#a96f4a', normX: 0.45, normY: 0.17 },
  { role: 'ST', number: 9, name: 'Torren', hairColor: '#2a221d', skinTone: '#dfa980', normX: 0.48, normY: 0.5 },
  { role: 'RW', number: 7, name: 'Marlo', hairColor: '#6f4222', skinTone: '#e3b38c', normX: 0.45, normY: 0.83 },
];

export const RED_ROSTER: RosterSlot[] = [
  { role: 'GK', number: 1, name: 'Halvorsen', hairColor: '#4c3828', skinTone: '#ecc4a0', normX: 0.96, normY: 0.5 },
  { role: 'LB', number: 3, name: 'Soren', hairColor: '#8d5b34', skinTone: '#f0c6a2', normX: 0.79, normY: 0.84 },
  { role: 'LCB', number: 4, name: 'Bram', hairColor: '#2b2019', skinTone: '#c68b60', normX: 0.82, normY: 0.61 },
  { role: 'RCB', number: 5, name: 'Kovac', hairColor: '#1d1815', skinTone: '#e5ba94', normX: 0.82, normY: 0.39 },
  { role: 'RB', number: 2, name: 'Drax', hairColor: '#36271d', skinTone: '#ba7e57', normX: 0.79, normY: 0.16 },
  { role: 'CDM', number: 6, name: 'Calder', hairColor: '#7a4b29', skinTone: '#eac09b', normX: 0.68, normY: 0.5 },
  { role: 'CM', number: 8, name: 'Novak', hairColor: '#1e1916', skinTone: '#d8a178', normX: 0.63, normY: 0.69 },
  { role: 'CAM', number: 10, name: 'Valen', hairColor: '#503420', skinTone: '#efc49e', normX: 0.61, normY: 0.31 },
  { role: 'LW', number: 7, name: 'Korin', hairColor: '#261e1a', skinTone: '#c88d64', normX: 0.55, normY: 0.83 },
  { role: 'ST', number: 11, name: 'Rourke', hairColor: '#b57b36', skinTone: '#f0c6a2', normX: 0.52, normY: 0.5 },
  { role: 'RW', number: 9, name: 'Stride', hairColor: '#3d281b', skinTone: '#e1b18a', normX: 0.55, normY: 0.17 },
];

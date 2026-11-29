// SIGHTROT tuning: every number that shapes the twist lives here, so the look
// (render.js), the rule (rot.js) and the HUD can never drift apart.

export const GAME_TITLE = 'SIGHTROT';
export const RELICS_TO_WIN = 12;

// Warm sun-bleached courses, draining to a wet mossy green-grey as rot sets in.
export const STONE_STAGES = [0xd8bf95, 0xb2a577, 0x7f8c58, 0x50662f];
export const BRICK_STAGES = [0xe2cda1, 0xbfb37e, 0x8c985f, 0x5c7536];
export const GROUND_COLOR = 0x545a56;
export const GROUND_DEEP = 0x3d4341;
export const PATH_COLOR = 0x444a47;
export const RIDGE_COLOR = 0x2a3533;
export const DEBRIS_COLOR = 0x6f6c58;
export const ROT_GLOW = 0xa6ff68;

export const RELIC_COLOR = 0xffc46b;
export const RELIC_CORE = 0xfff0c0;

export const SKY_TOP = 0x1d3042;
export const SKY_HORIZON = 0x8f9c94;
export const FOG_COLOR = 0x45534f;
export const FOG_NEAR = 24;
export const FOG_FAR = 120;

// The one rule: decay only runs while the keeper cannot see the block.
export const ROT = {
  checkInterval: 0.2, // seconds between scan slices
  slice: 0.55, // share of the soft blocks re-checked in one slice
  minSlice: 72, // always check at least this many blocks per slice
  stage1: 1.3, // first bright cracks: colour drains at once
  stage2: 3.8, // advanced rot: pitted, mossy, shivering, shedding grit
  stage3: 7.0, // brittle: pulsing glow, one breath from falling
  collapse: 11.5, // the block falls as debris and is gone for good
  sightRange: 76, // beyond the fog nothing counts as watched
  decayRange: 34, // stone further off lies dormant: the rot follows the keeper
  warnDistance: 18, // "close by" for the HUD's soft, near-rot warning
  warnDecaying: 8, // HUD starts calling out rot at this count
  warnCrumbling: 1,
  sporeRate: 30, // spore motes per second, drawn from blocks that are going
  ripple: 3.0, // a collapse shakes the rot into its neighbours
};

export const PLAYER = {
  radius: 0.32,
  height: 1.78,
  eye: 1.62,
  walk: 4.7,
  run: 7.0,
  accel: 36,
  friction: 12,
  gravity: 23,
  jump: 7.5,
  stepHeight: 1.02, // can climb a single course of stone without jumping
  reach: 5.2,
  hearts: 3,
  hurtCooldown: 1.2,
  spawnYaw: 0,
  coyote: 0.12,
  hardLanding: 18.5,
  ravineY: -6.5,
};

export const COLORS = {
  relic: RELIC_COLOR,
  altar: 0x8fd7c0,
  altarLit: 0xffc46b,
  spore: 0xa8dc7a,
  debris: DEBRIS_COLOR,
  highlight: 0xffe6b4,
};

export const SHOT_DEBRIS_HOLD = true;

// SIGHTROT — tuning for the ruin, its forgetting, and the keeper who watches it.
//
// Every number that shapes the twist lives here so the look (render.js), the rule
// (rot.js) and the HUD can never drift apart.

export const GAME_TITLE = 'SIGHTROT';
export const RELICS_TO_WIN = 12;

// Warm, sun-bleached courses for stone the keeper still sees. A block does not
// switch texture on the way down: it drains from this to a wet, mossy green-grey.
export const STONE_STAGES = [0xd8bf95, 0xb2a577, 0x7f8c58, 0x54683a];
export const BRICK_STAGES = [0xe2cda1, 0xbfb37e, 0x8c985f, 0x62773f];
export const GROUND_COLOR = 0x545a56;
export const GROUND_DEEP = 0x3d4341;
export const PATH_COLOR = 0x444a47;
export const RIDGE_COLOR = 0x2a3533;
export const DEBRIS_COLOR = 0x6f6c58;
export const ROT_GLOW = 0x9ada63;

export const RELIC_COLOR = 0xffc46b;
export const RELIC_CORE = 0xfff0c0;

export const SKY_TOP = 0x1d3042;
export const SKY_HORIZON = 0x8f9c94;
export const FOG_COLOR = 0x45534f;
export const FOG_NEAR = 24;
export const FOG_FAR = 120;

// The one rule. A block's decay clock only runs while the keeper cannot see it.
// Seeing it again freezes the clock where it stands: damage is permanent, but it
// never worsens under a watchful eye.
export const ROT = {
  checkInterval: 0.28, // seconds between scan slices
  slice: 0.34, // share of the soft blocks re-checked in one slice
  minSlice: 48, // always check at least this many blocks per slice
  stage1: 2.2, // first cracks: colour starts to drain
  stage2: 8, // advanced rot: pitted, mossy, tilted
  stage3: 14.5, // brittle: visibly crumbling, one breath from falling
  collapse: 24, // the block falls as debris and is gone for good
  sightRange: 76, // beyond the fog nothing counts as watched
  decayRange: 24, // stone further off lies dormant: the rot follows the keeper
  warnDistance: 14, // "close by" for the HUD's soft, near-rot warning
  warnDecaying: 8, // HUD starts calling out rot at this count
  warnCrumbling: 1,
  sporeRate: 11, // spore motes per second, drawn from blocks that are going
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

// Seconds a debris piece hugs the air in a staged screenshot scene, so the fall
// is visible in a still frame rather than already on the ground.
export const SHOT_DEBRIS_HOLD = true;

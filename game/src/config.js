// SIGHTROT — tuning for the ruin, its forgetting, and the keeper who watches it.
//
// Every number that shapes the twist lives here so the look (render.js), the rule
// (rot.js) and the HUD can never drift apart.
//
// The one revision of this pass is ROT. The old clock was patient: a block could
// stand in plain sight-absence for fifteen seconds before it fell, so a player's
// first half-minute in the ruin looked like any other voxel walk. The clock below
// is roughly a third faster at every threshold, and a collapse now shakes a wider
// ripple into its neighbours. A wall you turn your back on visibly drains, cracks
// and starts dropping within two or three seconds, and one fall takes the next
// bay with it — the twist is legible in a still frame and in the first glance away.

export const GAME_TITLE = 'SIGHTROT';
export const RELICS_TO_WIN = 12;

// Warm, sun-bleached courses for stone the keeper still sees. A block does not
// switch texture on the way down: it drains from this to a wet, mossy green-grey.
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

// The one rule. A block's decay clock only runs while the keeper cannot see it.
// Seeing it again freezes the clock where it stands: damage is permanent, but it
// never worsens under a watchful eye.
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

// Seconds a debris piece hugs the air in a staged screenshot scene, so the fall
// is visible in a still frame rather than already on the ground.
export const SHOT_DEBRIS_HOLD = true;

// Small deterministic helpers. The ruin's masonry jitter, its spore drift and the
// staged screenshot scenes all draw from seeded streams, so a given seed renders
// the same frame twice and a screenshot can be retaken without drift.
//
// The twist's effects layer keeps its own xorshift stream seeded from the world
// seed rather than sharing this file's generator: a collapse in front of the
// camera must not change the masonry shade of a wall behind it.

export function makeRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  const next = () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
  return {
    next,
    range: (a, b) => a + (b - a) * next(),
    int: (a, b) => Math.floor(a + (b - a + 1) * next()),
    sign: () => (next() < 0.5 ? -1 : 1),
    pick: (list) => list[Math.min(list.length - 1, Math.floor(next() * list.length))],
    chance: (p) => next() < p,
  };
}

// Stable hash of a block coordinate: masonry shade, spore side, tint. Never
// advances a stream, so drawing order cannot change the ruin's look. This is the
// one source of seeded variation the ridge and the coursing both use, which keeps
// the world identical between a title scene and a run.
export function hash3(x, y, z, salt = 0) {
  let h = 2166136261 ^ Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663)
    ^ Math.imul(z | 0, 83492791) ^ Math.imul(salt | 0, 2654435761);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);

// 0 at or below edge0, 1 at or above edge1, smooth in between. Used for the fade
// of debris and the corruption of a block's colour as it drains.
export function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

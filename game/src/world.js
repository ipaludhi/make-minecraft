// The ruin itself: one plaza, a colonnade, a hall of echoes, a broken span over a
// ravine and a tower crown, plus the ridge stubs that give the horizon its teeth.
//
// This file is plain data and small builders. Every block is a cube whose centre
// sits on an integer grid cell. Three kinds of stone matter to the rule:
//   sturdy — ground, dais, altar and the ruined ridge: watched or not, it holds.
//   soft   — bridge planks and rails: the keeper's own path, and the first to go.
//   brick  — every wall, pier, capital and lintel: it rots while unseen.
//
// The world also keeps the snapshot a restart needs, so a run can be replayed
// without rebuilding the scene or its meshes. The opening arena (arena.js) is
// built on top of this and folded into that snapshot by captureBaseline before
// the first run, so a restart restores the Beggar Ring's staged rot rather than
// truncating it away.

import { hash3 } from './random.js';

export const BLOCK = {
  SOFT: 'soft',
  BRICK: 'brick',
  STURDY: 'sturdy',
  PATH: 'path',
  ALTAR: 'altar',
  RIDGE: 'ridge',
};

export const GROUP_NAMES = {
  ring: { name: 'The Plaza Ring', kind: 'wall' },
  colonnade: { name: 'The North Colonnade', kind: 'pillar' },
  hall: { name: 'The Hall of Echoes', kind: 'hall' },
  span: { name: 'The Broken Span', kind: 'bridge' },
  court: { name: 'The Sunken Court', kind: 'hall' },
  crown: { name: 'The Tower Crown', kind: 'tower' },
};

export function createWorld(seed = 1) {
  const blocks = [];
  const grid = new Map();
  const groups = new Map();
  const relics = [];
  const keyOf = (x, y, z) => `${x}|${y}|${z}`;

  for (const [id, def] of Object.entries(GROUP_NAMES)) {
    groups.set(id, { id, name: def.name, kind: def.kind, blocks: [], active: 0, fallen: 0 });
  }

  function addBlock(x, y, z, type, groupId = null, sturdy = false) {
    const k = keyOf(x, y, z);
    if (grid.has(k)) return grid.get(k);
    const block = {
      x, y, z, k, type,
      group: groupId,
      sturdy: sturdy || type === BLOCK.STURDY || type === BLOCK.PATH
        || type === BLOCK.ALTAR || type === BLOCK.RIDGE,
      decay: 0,
      stage: 0,
      seen: true,
      solid: true,
      lastCheck: 0,
    };
    blocks.push(block);
    grid.set(k, block);
    if (groupId) groups.get(groupId).blocks.push(block);
    return block;
  }

  // A floor course, plus a darker course beneath it so the ruin has an edge. An
  // inlay predicate paints the darker paving of the processional path.
  function floor(x0, x1, z0, z1, y = 0, type = BLOCK.STURDY, inlay = null) {
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        addBlock(x, y, z, inlay && inlay(x, z) ? BLOCK.PATH : type);
        addBlock(x, y - 1, z, BLOCK.STURDY);
      }
    }
  }

  // A run of wall along X (constant z), with a ragged, collapsed skyline.
  function wallAlongX(x, z0, z1, height, groupId, holes = 0) {
    for (let z = z0; z <= z1; z++) {
      if (holes > 0 && Math.abs(z) % 5 === 0) continue;
      const droop = (Math.abs(z * 7 + x * 3) % 3 === 0) ? 1 : 0;
      for (let y = 1; y <= height - droop; y++) addBlock(x, y, z, BLOCK.BRICK, groupId);
    }
  }

  // A run of wall along Z (constant x), optionally with a doorway.
  function wallAlongZ(z, x0, x1, height, groupId, gapFrom = 99, gapTo = 99) {
    for (let x = x0; x <= x1; x++) {
      if (x >= gapFrom && x <= gapTo) continue;
      const droop = (Math.abs(x * 5 + z * 11) % 4 === 0) ? 1 : 0;
      for (let y = 1; y <= height - droop; y++) addBlock(x, y, z, BLOCK.BRICK, groupId);
    }
  }

  // A column: a shaft on a wider foot. Capitals are the arcade beams above, so a
  // colonnade reads as a run of arches rather than a row of toadstools.
  function column(x, z, height, groupId) {
    for (let y = 1; y <= height; y++) addBlock(x, y, z, BLOCK.BRICK, groupId);
    for (const dx of [-1, 1]) addBlock(x + dx, 1, z, BLOCK.BRICK, groupId);
    for (const dz of [-1, 1]) addBlock(x, 1, z + dz, BLOCK.BRICK, groupId);
  }

  // ---------------------------------------------------------------- ground
  const processional = (x, z) => Math.abs(x) <= 1 || (z === 6 && Math.abs(x) <= 13);
  floor(-14, 14, -2, 14, 0, BLOCK.STURDY, processional); // plaza
  floor(-3, 3, -18, -3, 0, BLOCK.STURDY, (x) => Math.abs(x) <= 1); // corridor under the gate
  floor(-14, 14, -32, -18, 0, BLOCK.STURDY, (x) => Math.abs(x) <= 1); // hall of echoes
  floor(-12, 12, -52, -40); // sunken court, the far lip of the ravine
  floor(-6, 6, -59, -52); // tower floor

  // ---------------------------------------------------------------- plaza ring
  wallAlongX(-14, -2, 14, 4, 'ring', 1);
  wallAlongX(14, -2, 14, 4, 'ring', 1);
  wallAlongZ(-2, -14, -5, 3, 'ring');
  wallAlongZ(-2, 5, 14, 3, 'ring');
  wallAlongZ(14, -14, 14, 2, 'ring', -2, 2);
  for (const x of [-10, -5, 5, 10]) {
    column(x, 1, 5, 'ring');
    column(x, 9, 4, 'ring');
  }
  // Two arcade beams tie the columns together; both are soft stone and one bay
  // of the south beam is already gone.
  for (const z of [1, 9]) {
    for (let x = -10; x <= -5; x++) {
      if (z === 9 && x === -7) continue;
      addBlock(x, 6, z, BLOCK.BRICK, 'ring');
    }
    for (let x = 5; x <= 10; x++) addBlock(x, 6, z, BLOCK.BRICK, 'ring');
  }
  // The north gate: two piers, one lintel, a broken crown.
  for (const x of [-2, 2]) {
    for (let y = 1; y <= 6; y++) addBlock(x, y, -3, BLOCK.BRICK, 'ring');
  }
  for (let x = -2; x <= 2; x++) addBlock(x, 7, -3, BLOCK.BRICK, 'ring');
  for (let x = -1; x <= 1; x++) addBlock(x, 8, -3, BLOCK.BRICK, 'ring');
  // A half-fallen arch frames the approach; its shoulders are the first things a
  // keeper sees begin to go, and they sit at the very edge of the cover frame.
  for (const x of [-7, 7]) {
    for (let y = 1; y <= 5; y++) addBlock(x, y, 6, BLOCK.BRICK, 'ring');
    for (const dz of [-1, 1]) addBlock(x, 1, 6 + dz, BLOCK.BRICK, 'ring');
  }
  for (const x of [-8, -6, 6, 8]) addBlock(x, 6, 6, BLOCK.BRICK, 'ring');
  addBlock(-7, 6, 6, BLOCK.BRICK, 'ring');
  addBlock(7, 6, 6, BLOCK.BRICK, 'ring');
  addBlock(-6, 7, 6, BLOCK.BRICK, 'ring');
  // Rubble from the arch, scattered where it landed. Soft stone: it rots too.
  for (const [x, z] of [[-9, 8], [-8, 10], [9, 8], [7, 10]]) {
    addBlock(x, 1, z, BLOCK.BRICK, 'ring');
  }
  // Fallen drums of a column, well off the processional path.
  for (let i = 0; i < 3; i++) addBlock(-12 + i, 1, 2, BLOCK.BRICK, 'ring');
  for (let i = 0; i < 2; i++) addBlock(9 + i, 1, 12, BLOCK.BRICK, 'ring');

  // ---------------------------------------------------------------- colonnade
  wallAlongX(-4, -18, -3, 3, 'colonnade');
  wallAlongX(4, -18, -3, 3, 'colonnade');
  for (let z = -16; z <= -4; z += 4) {
    for (let x = -4; x <= 4; x++) addBlock(x, 4, z, BLOCK.SOFT, 'colonnade');
    addBlock(-4, 3, z, BLOCK.BRICK, 'colonnade');
    addBlock(4, 3, z, BLOCK.BRICK, 'colonnade');
  }

  // ---------------------------------------------------------------- hall of echoes
  wallAlongX(-14, -32, -19, 4, 'hall');
  wallAlongX(14, -32, -19, 4, 'hall');
  wallAlongZ(-18, -14, -4, 3, 'hall');
  wallAlongZ(-18, 4, 14, 3, 'hall');
  wallAlongZ(-32, -14, -2, 4, 'hall');
  wallAlongZ(-32, 2, 14, 4, 'hall');
  for (const x of [-8, 0, 8]) {
    for (const z of [-27, -22]) column(x, z, 5, 'hall');
  }
  // The dais holding the hall's relic is load-bearing: it never rots.
  for (let x = -1; x <= 1; x++) {
    for (let z = -30; z <= -28; z++) addBlock(x, 1, z, BLOCK.BRICK, null, true);
  }
  addBlock(0, 2, -29, BLOCK.BRICK, null, true);

  // ---------------------------------------------------------------- the broken span
  // The only way across the ravine. Every plank is soft: look away too long and
  // the path behind you is gone.
  for (let z = -40; z <= -32; z++) {
    for (let x = -1; x <= 1; x++) addBlock(x, 0, z, BLOCK.SOFT, 'span');
  }
  for (let z = -39; z <= -33; z += 2) {
    addBlock(-2, 1, z, BLOCK.SOFT, 'span');
    addBlock(2, 1, z, BLOCK.SOFT, 'span');
  }
  // Ancient supports drop into the ravine. Sturdy: they are not the path.
  for (const z of [-34, -37]) {
    for (const x of [-1, 1]) {
      for (let y = -6; y <= -1; y++) addBlock(x, y, z, BLOCK.STURDY);
    }
  }

  // ---------------------------------------------------------------- sunken court
  wallAlongX(-12, -52, -41, 4, 'court');
  wallAlongX(12, -52, -41, 4, 'court');
  wallAlongZ(-40, -12, -2, 3, 'court');
  wallAlongZ(-40, 2, 12, 3, 'court');
  wallAlongZ(-52, -12, -3, 5, 'court');
  wallAlongZ(-52, 3, 12, 5, 'court');
  for (const x of [-7, 0, 7]) {
    for (const z of [-48, -44]) column(x, z, 4, 'court');
  }

  // ---------------------------------------------------------------- tower crown
  wallAlongX(-6, -59, -52, 7, 'crown');
  wallAlongX(6, -59, -52, 7, 'crown');
  wallAlongZ(-59, -6, 6, 7, 'crown', -2, 2);
  wallAlongZ(-52, -6, -4, 5, 'crown');
  wallAlongZ(-52, 4, 6, 5, 'crown');
  for (let x = -3; x <= 3; x++) {
    if (x === 0) continue;
    for (let y = 3; y <= 4; y++) addBlock(x, y, -59, BLOCK.BRICK, 'crown');
  }
  for (const z of [-56, -54]) {
    addBlock(-6, 4, z, BLOCK.BRICK, 'crown');
    addBlock(6, 4, z, BLOCK.BRICK, 'crown');
  }

  // ---------------------------------------------------------------- altar
  for (let x = -1; x <= 1; x++) {
    for (let z = -57; z <= -55; z++) addBlock(x, 1, z, BLOCK.ALTAR, null, true);
  }
  addBlock(0, 2, -56, BLOCK.ALTAR, null, true);

  // ---------------------------------------------------------------- the ridge
  // Distant stubs across the void, never reachable, there for silhouette and fog.
  // The seed picks which teeth have snapped off, so two runs share a skyline only
  // by accident while both keep the same near world.
  const ridge = [
    [-30, 6, -8, 4, 9], [-36, -4, -26, 5, 14], [31, 8, -16, 4, 7],
    [38, -8, -38, 5, 17], [-28, 4, -46, 4, 6], [27, 2, -56, 3, 12],
    [-34, 10, -62, 4, 10], [33, -14, -66, 4, 15], [-24, 12, 8, 3, 5],
    [24, -16, 4, 3, 8],
  ];
  for (const [bx, za, zb, width, height] of ridge) {
    const z0 = Math.min(za, zb);
    for (let x = bx; x < bx + width; x++) {
      for (let z = z0; z < z0 + width; z++) {
        for (let y = -4; y <= height; y++) {
          const tooth = (Math.abs(x * 13 + z * 7) % 5 === 0 && y > height - 2) ? 1 : 0;
          const snapped = y > height - 3 && hash3(x, y, z, seed + 17) > 0.9 ? 1 : 0;
          if (tooth || snapped) continue;
          addBlock(x, y, z, BLOCK.RIDGE);
        }
      }
    }
  }

  // ---------------------------------------------------------------- relics
  const relicSpots = [
    [-10, 1.75, 6], [10.5, 1.75, 3.5], [0, 1.75, 12.5],
    [-1.5, 1.75, -8], [2.5, 1.75, -14],
    [-10, 1.75, -22], [9, 1.75, -27], [0, 2.95, -29],
    [0, 2.0, -36],
    [-8, 1.75, -44], [7, 1.75, -48],
    [3.2, 1.75, -54],
  ];
  relicSpots.forEach(([x, y, z], i) => {
    relics.push({ id: i, x, y, z, collected: false });
  });
  // Low plinths under the relics that stand in the open, so each is a visible
  // destination rather than a mote in the air. Sturdy: a plinth is not the prize.
  for (const index of [0, 1, 2, 5, 6, 9, 10]) {
    const relic = relics[index];
    addBlock(Math.round(relic.x), 1, Math.round(relic.z), BLOCK.BRICK, null, true);
  }

  const spawn = { x: 0, y: 0.5, z: 10 };
  const checkpoints = [
    { x: 0, y: 0.5, z: 10, label: 'the plaza' },
    { x: 0, y: 0.5, z: -24, label: 'the hall of echoes' },
    { x: 0, y: 0.5, z: -45, label: 'the sunken court' },
  ];

  let initialCount = blocks.length;
  let snapshot = blocks.map((block) => ({ solid: block.solid, stage: block.stage, decay: block.decay }));

  // Anything built onto the ruin after createWorld (the opening rot arena) is
  // folded into the baseline before the first run, so a restart restores that
  // scene too instead of truncating it away. Called by the game after arena.js
  // has dressed the spawn.
  function captureBaseline() {
    initialCount = blocks.length;
    snapshot = blocks.map((block) => ({ solid: block.solid, stage: block.stage, decay: block.decay }));
  }

  const world = {
    seed,
    blocks,
    grid,
    groups,
    relics,
    spawn,
    checkpoints,
    keyOf,
    addBlock,
    captureBaseline,
    initialCount,
    arena: null,
    altar: { x: 0, y: 2, z: -56 },
    ravine: { z0: -39, z1: -33 },
    bounds: { x0: -15, x1: 15, z0: -60, z1: 15 },

    // Undo a run: drop anything the keeper placed, restore the snapshot, rebuild
    // the grid. Meshes are re-synced by the caller.
    reset() {
      blocks.length = initialCount;
      grid.clear();
      for (let i = 0; i < initialCount; i++) {
        const block = blocks[i];
        const saved = snapshot[i];
        block.solid = saved.solid;
        block.stage = saved.stage;
        block.decay = saved.decay;
        block.seen = true;
        block.wasSeen = true;
        block.dormant = false;
        block.chained = false;
        block.lastCheck = 0;
        grid.set(block.k, block);
      }
      for (const relic of relics) relic.collected = false;
      for (const group of groups.values()) {
        group.active = 0;
        group.fallen = 0;
      }
      return world;
    },

    // Shared by the rot system and the HUD: how much of each named structure is
    // still standing, and how much of it is going right now.
    groupState(id) {
      const group = groups.get(id);
      if (!group) return null;
      let solid = 0;
      let active = 0;
      let worst = 0;
      for (const block of group.blocks) {
        if (block.solid) solid++;
        if (block.solid && !block.seen && block.stage > 0) {
          active++;
          if (block.stage > worst) worst = block.stage;
        }
      }
      return {
        id,
        name: group.name,
        kind: group.kind,
        total: group.blocks.length,
        solid,
        active,
        worst,
        integrity: group.blocks.length === 0 ? 1 : solid / group.blocks.length,
      };
    },
  };

  return world;
}

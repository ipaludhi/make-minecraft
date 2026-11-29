// The Beggar Ring: the small, already-failing arena the keeper wakes inside, so
// three stages of rot are in frame before the first step. A vault sits behind
// the west wall and only opens if the keeper turns their back on it.

import { BLOCK } from './world.js';
import { ROT } from './config.js';
import { hash3 } from './random.js';

export const ARENA_GROUP = 'rotring';
export const ARENA_NAME = 'The Beggar Ring';

function decayFor(stage) {
  if (stage <= 0) return 0;
  if (stage === 1) return ROT.stage1 + 0.45;
  if (stage === 2) return ROT.stage2 + 0.9;
  return ROT.stage3 + 1.1;
}

function free(world, x, y, z) {
  return !world.grid.has(`${x}|${y}|${z}`);
}

export function decorateArena(world) {
  if (!world.groups.has(ARENA_GROUP)) {
    world.groups.set(ARENA_GROUP, {
      id: ARENA_GROUP,
      name: ARENA_NAME,
      kind: 'arena',
      blocks: [],
      active: 0,
      fallen: 0,
    });
  }

  const intro = [];
  const vault = [];

  function place(x, y, z, stage = 0) {
    if (!free(world, x, y, z)) return null;
    const block = world.addBlock(x, y, z, BLOCK.BRICK, ARENA_GROUP);
    block.decay = decayFor(stage);
    block.stage = stage;
    block.seen = stage === 0;
    block.wasSeen = stage === 0;
    return block;
  }

  function frame(x, y, z) {
    if (!free(world, x, y, z)) return;
    world.addBlock(x, y, z, BLOCK.BRICK, null, true);
  }

  for (let z = 11; z <= 13; z++) {
    for (let y = 1; y <= 3; y++) {
      const block = place(-4, y, z, 2);
      if (block) {
        block.vault = true;
        vault.push(block);
      }
    }
  }
  for (let z = 5; z <= 14; z++) {
    if (z >= 11) {
      if (z !== 12) place(-4, 4, z, z < 9 ? 2 : 1);
      continue;
    }
    const ragged = hash3(-4, 1, z, world.seed + 5) > 0.84 ? 1 : 0;
    for (let y = 1; y <= 4 - ragged; y++) {
      const stage = z >= 8 && z <= 10 ? 3 : z <= 7 ? 2 : 1;
      place(-4, y, z, stage);
    }
  }

  for (let z = 6; z <= 14; z++) {
    const ragged = hash3(4, 1, z, world.seed + 9) > 0.8 ? 1 : 0;
    for (let y = 1; y <= 4 - ragged; y++) {
      const stage = z >= 12 ? 3 : z >= 8 ? 1 : 2;
      place(4, y, z, stage);
    }
  }

  for (let x = -4; x <= 4; x++) {
    for (let y = 1; y <= 4; y++) {
      if (y <= 2 && Math.abs(x) <= 1) continue;
      place(x, y, 14, y === 1 ? 2 : x === 0 ? 3 : 1);
    }
  }

  for (let x = -4; x <= 4; x++) {
    if (Math.abs(x) <= 1) continue;
    place(x, 1, 5, 2);
    place(x, 2, 5, 2);
    place(x, 3, 5, x === -4 || x === 4 ? 3 : 1);
  }
  for (let x = -4; x <= 4; x++) {
    const block = place(x, 5, 5, 2);
    if (block && Math.abs(x) <= 2) {
      block.decay = ROT.collapse - 0.9;
      block.stage = 3;
      block.seen = false;
      block.wasSeen = false;
      intro.push(block);
    }
    if (block && Math.abs(x) === 4) {
      block.decay = ROT.stage3 + 1.6;
      block.stage = 3;
    }
  }
  place(-4, 4, 5, 3);
  place(4, 4, 5, 3);

  for (let y = 1; y <= 3; y++) {
    const block = place(-2, y, 8, 3);
    if (block) {
      block.decay = ROT.collapse - 0.7 - y * 0.12;
      block.stage = 3;
      intro.push(block);
    }
  }
  place(-3, 1, 8, 3);
  place(-2, 1, 7, 3);
  place(2, 1, 9, 2);
  place(3, 1, 12, 1);

  for (let z = 10; z <= 14; z++) {
    frame(-7, 1, z);
    frame(-7, 2, z);
  }
  for (const z of [10, 14]) {
    frame(-6, 1, z);
    frame(-6, 2, z);
    frame(-5, 1, z);
  }
  frame(-5, 2, 10);
  frame(-5, 2, 14);

  world.arena = {
    group: ARENA_GROUP,
    name: ARENA_NAME,
    vault,
    intro,
    vaultSpot: { x: -5.4, y: 1.15, z: 12 },
    pierSpot: { x: -2, y: 1.4, z: 8 },
  };

  return world.arena;
}

// Stages the opening beats: the ring's warning, then the pier and the arch fall
// through the rot system, exactly like any other collapse.
export class ArenaDirector {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.time = 0;
    this.stage = 0;
    this.queued = [];
    this.pending = [];
  }

  reset() {
    this.active = false;
    this.time = 0;
    this.stage = 0;
    this.queued = [];
    this.pending = [];
  }

  start() {
    this.reset();
    this.active = true;
    const arena = this.game.world.arena;
    if (!arena) return;
    this.queued = arena.intro.filter((block) => block && block.solid);
    this.stage = 0;
  }

  update(dt) {
    if (!this.active) return;
    this.time += dt;
    const game = this.game;

    if (this.stage === 0 && this.time > 0.2) {
      this.stage = 1;
      if (game.sightmeter) {
        game.sightmeter.message('THE BEGGAR RING IS ALREADY ROTTING', 'rot', 3.2);
      }
    }

    if (this.stage === 1 && this.time > 0.8) {
      this.stage = 2;
      game.hud.toast('THE PIER GIVES WAY — STONE DROPS SPOIL WHEN IT FALLS', 'bad', 3.4);
      for (let i = 0; i < 3; i++) this.fall(i * 0.09);
      if (game.sightmeter) game.sightmeter.flash('ROT BURSTS', 1.4);
    }

    if (this.stage === 2 && this.time > 1.35) {
      this.stage = 3;
      for (let i = 3; i < 6; i++) this.fall(i * 0.07);
      if (game.loot) game.loot.spawnCache(-2, 1.4, 8, 3, 14);
      if (game.sightmeter) game.sightmeter.message('SPOIL DROPPED — WALK OVER IT', 'good', 2.6);
    }

    for (let i = this.pending.length - 1; i >= 0; i--) {
      const item = this.pending[i];
      if (this.time < item.at) continue;
      this.pending.splice(i, 1);
      if (item.block.solid) this.game.rot.collapse(item.block);
    }

    if (this.stage === 3 && this.time > 3.2) {
      this.stage = 4;
      this.active = false;
    }
  }

  fall(delay) {
    const block = this.queued.shift();
    if (!block || !block.solid) return;
    if (delay <= 0) this.game.rot.collapse(block);
    else this.pending.push({ block, at: this.time + delay });
  }
}

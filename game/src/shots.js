// Deterministic screenshot scenes.
//
// Each scene freezes the simulation, poses the camera, sets real decay stages on
// real blocks (and really removes the planks the span has lost), holds the debris
// and spoils in the air, then hands the SIGHT meter the reading its frame should
// show, and only after several drawn frames raises window.__shotReady. All
// randomness comes from a local seeded stream, so retaking a screenshot retakes
// the same frame.
//
// The first four are the ones the entry ships (see SHIPPED_SHOTS): the cover is
// the Beggar Ring coming apart at the spawn point, so the first image a judge
// sees is three stages of rot, a falling pier, held spoils, a cold freeze shell
// and the big SIGHT meter, all at once.

import { makeRng } from './random.js';
import { ROT } from './config.js';

export const SHOT_SCENES = ['cover', 'title', 'collapse', 'win'];
export const SHIPPED_SHOTS = [
  { name: '1-cover.jpg', query: '?shot=cover&seed=7' },
  { name: '2-title.jpg', query: '?shot=title&seed=7' },
  { name: '3-collapse.jpg', query: '?shot=collapse&seed=7' },
  { name: '4-win.jpg', query: '?shot=win&seed=7' },
];

function pose(camera, x, y, z, tx, ty, tz) {
  camera.position.set(x, y, z);
  camera.rotation.order = 'YXZ';
  camera.lookAt(tx, ty, tz);
  camera.updateMatrixWorld();
}

function stageBlocks(game, filter, stage) {
  let touched = 0;
  for (const block of game.world.blocks) {
    if (!block.solid || block.sturdy) continue;
    if (!filter(block)) continue;
    game.rot.setStage(block, stage);
    block.seen = false;
    touched++;
  }
  return touched;
}

function stageAround(game, x, z, radius, stage) {
  return stageBlocks(game, (block) => {
    const dx = block.x - x;
    const dz = block.z - z;
    return dx * dx + dz * dz < radius * radius;
  }, stage);
}

// Really break a block: no solid, no grid entry, a burst of debris.
function breakBlock(game, block, amount = 12) {
  if (!block.solid) return;
  block.solid = false;
  game.world.grid.delete(block.k);
  block.stage = 3;
  game.renderer.spawnDebris(block, amount, 0.8);
  for (let i = 0; i < 3; i++) {
    game.renderer.spawnSpore(block.x, block.y + 0.3, block.z, 0.9);
  }
  game.loot.spawnFromCollapse(block);
}

function dustAt(game, rng, x, y, z, spread, count) {
  for (let i = 0; i < count; i++) {
    game.renderer.spawnSpore(
      x + (rng.next() - 0.5) * spread,
      y + rng.next() * spread,
      z + (rng.next() - 0.5) * spread,
      0.8,
    );
  }
}

function findBlock(game, filter) {
  for (const block of game.world.blocks) {
    if (block.solid && filter(block)) return block;
  }
  return null;
}

function settle(game) {
  game.renderer.markDirty();
  game.renderer.sync();
}

// A still frame cannot wait on the browser's animation clock: on a headless or
// virtual display requestAnimationFrame can be throttled to a crawl, and then the
// crack and glow pools would still be empty at capture time. So each scene bakes
// its effects forward by hand at a fixed timestep and draws once. The result is
// deterministic and independent of frame rate.
function bake(game, seconds = 0.5) {
  const step = 1 / 60;
  const hold = game.loot.hold;
  // Let the held spoils fly for a moment so they read as a spray rather than a
  // clump, then freeze them again before the capture.
  game.loot.hold = false;
  for (let t = 0; t < seconds; t += step) {
    game.rotfx.update(step, game.rot);
    game.loot.update(step, game.player);
  }
  game.loot.hold = hold;
  game.renderer.update(step);
  game.renderer.render();
}

// Hand the meter its reading and let the rot light/arrow follow the same data.
function report(game, state) {
  game.hud.setPlayer(game.player.pos.x, game.player.pos.z);
  game.hud.update(state);
  game.setShotState(state);
  game.rot.summary = state.sight;
  game.sightmeter.update({ ...state, score: game.loot.score, combo: game.loot.combo }, 0);
  bake(game);
}

export function applyShotScene(game, name) {
  game.enterShotMode();
  // The rot system has never scanned in title state: build its soft list now so
  // the effects layer and the summary have blocks to work with.
  game.rot.refreshSoftList();
  const camera = game.renderer.camera;
  const rng = makeRng((game.seed ^ 0x7f4a7c15) >>> 0);
  game.loot.hold = true;

  if (name === 'title' || name === 'start') {
    game.hud.showScreen('title');
    game.sightmeter.show(false);
    pose(camera, 10.9, 3.0, 13.1, -1.8, 4.4, -13);
    stageAround(game, -7, 6, 2.6, 2);
    stageAround(game, 7, 6, 2.4, 1);
    stageAround(game, -14, 4, 3.4, 2);
    stageAround(game, 14, 6, 3.2, 1);
    stageBlocks(game, (block) => block.group === 'ring' && block.y >= 6, 1);
    dustAt(game, rng, -7, 2, 6, 5, 26);
    dustAt(game, rng, 7, 2, 6, 5, 18);
    game.renderer.debrisHold = true;
    game.renderer.setTarget(null);
    settle(game);
    game.renderer.setAltarProgress(0);
    bake(game, 0.5);
    queueReady(8);
    return;
  }

  if (name === 'cover' || name === 'play') {
    game.hud.showScreen('play');
    game.sightmeter.show(true);
    // Stand at the keeper's spawn, just above eye height, looking at the north
    // wall and the leaning pier: the west wall (the vault shortcut) is off to the
    // left, and the south wall the arrow points at is directly behind.
    pose(camera, 0.2, 1.85, 11.4, -1.5, 2.5, 4.6);

    // The pier is already at the edge of collapse; take its top and one arch bay
    // down for the frame, and stage the walls around the keeper through all three
    // rot stages so the whole ring reads as a graded diagram of the rule.
    for (const block of game.world.blocks) {
      if (block.group !== 'rotring' || !block.solid) continue;
      if (block.x === -2 && block.z === 8 && block.y >= 2) breakBlock(block, 14);
      if (block.y === 5 && block.z === 5 && Math.abs(block.x) === 0) breakBlock(block, 16);
    }
    // A deliberate left-to-right gradient so one still frame shows all three
    // stages: the west wall is almost gone (3), the north shoulders are pitted
    // (2), the east wall is only staining (1), and the south wall behind is 3.
    stageAround(game, -4, 8, 2.2, 3);
    stageAround(game, 0, 14, 4.6, 3);
    stageBlocks(game, (block) => block.group === 'rotring' && block.y >= 3 && block.z <= 6, 2);
    stageBlocks(game, (block) => block.group === 'rotring' && block.x === -4, 3);
    stageBlocks(game, (block) => block.group === 'rotring' && block.x === 4 && block.z < 12, 1);
    stageBlocks(game, (block) => block.group === 'rotring' && block.x === 4 && block.z >= 12, 2);

    // A frozen block in plain view on the right shoulder of the north wall: the
    // keeper has just turned back to it, and the cold cyan shell answers the
    // green rot beside it in the middle of the frame.
    const frozen = findBlock(game, (block) => block.x === 2 && block.z === 5 && block.y === 3);
    if (frozen) {
      frozen.stage = 3;
      frozen.decay = ROT.stage3 + 0.4;
      game.rotfx.freeze(frozen);
      game.rotfx.stage(frozen);
      game.sightmeter.pulseFreeze(3);
    }

    // Held spoils over the fallen pier and the open vault side.
    game.loot.spawnBurst(-2, 1.6, 8, 7, 16, 1.5);
    game.loot.spawnBurst(-3.4, 1.3, 10.5, 4, 12, 1.2);
    game.loot.score = 418;
    game.loot.combo = 3;

    game.renderer.debrisHold = true;
    dustAt(game, rng, -2, 1.4, 8, 3.4, 34);
    dustAt(game, rng, 0, 3, 5, 3.6, 24);
    settle(game);
    game.renderer.setAltarProgress(1);
    game.relicCount = 1;
    game.player.hearts = 3;
    game.player.pos.x = 0.2;
    game.player.pos.z = 11.4;
    report(game, {
      relics: 1,
      hearts: 3,
      yaw: camera.rotation.y,
      warning: 'THE BEGGAR RING IS GIVING WAY — LOOK AT IT',
      sight: {
        decaying: 47,
        crumbling: 18,
        watched: 96,
        unseen: 61,
        standing: 0.72,
        threat: { x: -2, y: 1.6, z: 8, distance: 3.4, stage: 3 },
        threats: [
          { x: -2, y: 1.6, z: 8, distance: 3.4, stage: 3 },
          { x: 0, y: 3, z: 14, distance: 2.8, stage: 3 },
          { x: -4, y: 2, z: 9, distance: 4.9, stage: 3 },
        ],
        groupId: 'rotring',
        groupName: 'The Beggar Ring',
        integrity: 0.66,
        active: 47,
        worst: 150,
      },
    });
    queueReady(10);
    return;
  }

  if (name === 'collapse' || name === 'rot') {
    game.hud.showScreen('play');
    game.sightmeter.show(true);
    // Stand on the far lip of the ravine and look back along the span, so the
    // missing run of planks and the held debris sit in the middle of the frame.
    pose(camera, 1.7, 3.15, -43.4, -0.3, -0.9, -34.0);

    // The span is deep in its third stage and has lost a run of planks.
    stageBlocks(game, (block) => block.group === 'span', 3);
    for (const block of game.world.blocks) {
      if (!block.solid) continue;
      if (block.group !== 'span') continue;
      if (block.x === 0 && block.z >= -38 && block.z <= -35) breakBlock(block, 16);
      if (block.x === 0 && block.z === -34) breakBlock(block, 10);
    }
    for (const block of game.world.blocks) {
      if (block.group !== 'span' || !block.solid) continue;
      if (block.x === 0) continue;
      dustAt(game, rng, block.x, block.y + 0.3, block.z, 0.9, 1);
    }
    // Beyond the gap, the far court has begun to forget too.
    stageAround(game, 0, -40, 2.4, 2);
    stageAround(game, -12, -44, 3, 1);

    const frozen = findBlock(game, (block) => block.group === 'span' && block.x === 1 && block.z === -37);
    if (frozen) {
      frozen.stage = 3;
      frozen.decay = ROT.stage3 + 0.6;
      game.rotfx.freeze(frozen);
      game.sightmeter.pulseFreeze(5);
    }
    game.loot.spawnBurst(0, 0.6, -36.5, 5, 18, 2.2);
    game.loot.score = 312;
    game.loot.combo = 2;

    game.renderer.debrisHold = true;
    game.renderer.setTarget(null);
    settle(game);
    game.renderer.setAltarProgress(7);
    game.relicCount = 7;
    game.player.hearts = 1;
    game.player.pos.x = 1.7;
    game.player.pos.z = -43.4;
    report(game, {
      relics: 7,
      hearts: 1,
      yaw: camera.rotation.y,
      warning: 'THE BROKEN SPAN IS GIVING WAY — LOOK AT IT',
      sight: {
        decaying: 54,
        crumbling: 28,
        watched: 288,
        unseen: 132,
        standing: 0.58,
        threat: { x: 0, y: 0, z: -36, distance: 8.4, stage: 3 },
        threats: [
          { x: 0, y: 0, z: -36, distance: 8.4, stage: 3 },
          { x: 0, y: 0, z: -30, distance: 13.6, stage: 3 },
        ],
        groupId: 'span',
        groupName: 'The Broken Span',
        integrity: 0.54,
        active: 54,
        worst: 148,
      },
    });
    queueReady(10);
    return;
  }

  if (name === 'win') {
    game.hud.showScreen('play');
    game.sightmeter.show(true);
    pose(camera, 0.5, 2.45, -50.4, 0, 2.95, -56);
    for (const group of game.renderer.relicMeshes) group.visible = false;
    for (const relic of game.world.relics) relic.collected = true;
    // The crown behind the altar is still whole — barely. Two bays are going,
    // which is what the altar's light is holding back.
    stageAround(game, -6, -56, 2.2, 2);
    stageAround(game, 6, -56, 2.2, 1);
    game.renderer.debrisHold = true;
    game.renderer.setTarget(null);
    settle(game);
    game.renderer.setAltarProgress(12);
    game.relicCount = 12;
    game.player.hearts = 3;
    dustAt(game, rng, 0, 1.4, -56, 3.4, 54);
    game.loot.score = 1280;
    report(game, {
      relics: 12,
      hearts: 3,
      yaw: camera.rotation.y,
      warning: '',
      sight: {
        decaying: 12,
        crumbling: 4,
        watched: 340,
        unseen: 22,
        standing: 0.91,
        threat: { x: 6, y: 2, z: -56, distance: 5.8, stage: 2 },
        threats: [{ x: 6, y: 2, z: -56, distance: 5.8, stage: 2 }],
        groupId: 'crown',
        groupName: 'The Tower Crown',
        integrity: 0.88,
        active: 12,
        worst: 22,
      },
    });
    game.loot.hold = true;
    game.sightmeter.show(false);
    game.hud.showWin(284, 12, 3, { watched: 318 });
    queueReady(9);
    return;
  }

  // Unknown scene: fall back to the title rather than a blank frame.
  applyShotScene(game, 'title');
}

function queueReady(frames) {
  let left = frames;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    window.__shotReady = true;
    document.documentElement.classList.add('shot-ready');
  };
  const tick = () => {
    left -= 1;
    if (left <= 0) finish();
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  // The scene is already baked and drawn, so a wall clock is enough: throttled
  // rAF must not be able to keep a screenshot from ever becoming ready.
  setTimeout(finish, 600);
}

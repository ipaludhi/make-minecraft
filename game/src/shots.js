// Deterministic screenshot scenes.
//
// Each scene freezes the simulation, poses the camera, sets real decay stages on
// real blocks (and really removes the planks the span has lost), holds the debris
// in the air, and only then raises window.__shotReady. All randomness comes from a
// local seeded stream, so retaking a screenshot retakes the same frame.
//
// The scene names are what shots.json and the screenshot driver ask for; the first
// four are the ones the entry ships (see SHIPPED_SHOTS).

import { makeRng } from './random.js';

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
function breakBlock(game, block, rng, amount = 12) {
  block.solid = false;
  game.world.grid.delete(block.k);
  block.stage = 3;
  game.renderer.spawnDebris(block, amount, 0.8);
  for (let i = 0; i < 3; i++) {
    game.renderer.spawnSpore(block.x, block.y + 0.3, block.z, 0.9);
  }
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

function settle(game) {
  game.renderer.markDirty();
  game.renderer.sync();
}

function report(game, state) {
  game.hud.setPlayer(game.player.pos.x, game.player.pos.z);
  game.hud.update(state);
}

export function applyShotScene(game, name) {
  game.enterShotMode();
  const camera = game.renderer.camera;
  const rng = makeRng((game.seed ^ 0x7f4a7c15) >>> 0);

  if (name === 'title' || name === 'start') {
    game.hud.showScreen('title');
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
    queueReady(6);
    return;
  }

  if (name === 'cover' || name === 'play') {
    game.hud.showScreen('play');
    game.state = 'playing-look';
    pose(camera, 0.9, 2.6, 13.45, -0.3, 3.7, -9.5);
    // The relic that stands at the spawn point would sit inside the lens here;
    // the frame is about the arch going, not the keeper's own doorstep.
    game.renderer.hideRelic(2);

    // Both shoulders of the arch are going, and the left one has already shed
    // its crown; the gate and the far hall stay whole in the middle of frame.
    stageAround(game, -7, 6, 2.5, 3);
    stageAround(game, -6, 7, 1.6, 3);
    stageAround(game, 7, 6, 2.5, 2);
    stageAround(game, 8, 6, 1.8, 1);
    stageAround(game, -14, 4, 3.2, 2);
    stageAround(game, 14, 4, 3.2, 1);
    stageAround(game, -10, 9, 2.6, 2);
    stageAround(game, 10, 9, 2.6, 1);
    stageBlocks(game, (block) => block.group === 'ring' && block.y === 1 && block.z > 9, 2);

    for (const block of game.world.blocks) {
      if (block.group !== 'ring') continue;
      if (!block.solid) continue;
      if (block.x === -7 && block.z === 6 && block.y >= 4) breakBlock(game, block, rng, 9);
      if (block.x === -6 && block.z === 6 && block.y === 7) breakBlock(game, block, rng, 7);
    }
    game.renderer.debrisHold = true;
    dustAt(game, rng, -7, 1.5, 6, 5.5, 40);
    dustAt(game, rng, 7, 1.5, 6, 5.5, 30);
    dustAt(game, rng, 11, 1.5, 4, 4, 14);
    settle(game);
    game.renderer.setAltarProgress(4);
    game.relicCount = 4;
    game.player.hearts = 2;
    game.player.pos.x = 0.9;
    game.player.pos.z = 13.45;
    report(game, {
      relics: 4,
      hearts: 2,
      yaw: camera.rotation.y,
      warning: 'THE PLAZA RING IS GIVING WAY — LOOK AT IT',
      sight: {
        decaying: 31,
        crumbling: 9,
        watched: 366,
        unseen: 104,
        standing: 0.86,
        threat: { x: -7, y: 3, z: 6, distance: 9.1 },
        groupId: 'ring',
        groupName: 'The Plaza Ring',
        integrity: 0.71,
        active: 31,
        worst: 96,
      },
    });
    queueReady(6);
    return;
  }

  if (name === 'collapse' || name === 'rot') {
    game.hud.showScreen('play');
    // Stand on the far lip of the ravine and look back along the span, so the
    // missing run of planks and the held debris sit in the middle of the frame.
    pose(camera, 1.7, 3.15, -43.4, -0.3, -0.9, -34.0);

    // The span is deep in its third stage and has lost a run of planks.
    stageBlocks(game, (block) => block.group === 'span', 3);
    for (const block of game.world.blocks) {
      if (!block.solid) continue;
      if (block.group !== 'span') continue;
      if (block.x === 0 && block.z >= -38 && block.z <= -35) breakBlock(game, block, rng, 16);
      if (block.x === 0 && block.z === -34) breakBlock(game, block, rng, 10);
    }
    for (const block of game.world.blocks) {
      if (block.group !== 'span' || !block.solid) continue;
      if (block.x === 0) continue;
      dustAt(game, rng, block.x, block.y + 0.3, block.z, 0.9, 1);
    }
    // Beyond the gap, the far court has begun to forget too.
    stageAround(game, 0, -40, 2.4, 2);
    stageAround(game, -12, -44, 3, 1);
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
        threat: { x: 0, y: 0, z: -36, distance: 8.4 },
        groupId: 'span',
        groupName: 'The Broken Span',
        integrity: 0.54,
        active: 54,
        worst: 148,
      },
    });
    queueReady(7);
    return;
  }

  if (name === 'win') {
    pose(camera, 0.5, 2.45, -50.4, 0, 2.95, -56);
    for (const group of game.renderer.relicMeshes) group.visible = false;
    for (const relic of game.world.relics) relic.collected = true;
    // The crown behind the altar is still whole — barely. Two bays are going,
    // which is what the altar's light is holding back.
    stageAround(game, -6, -56, 2.2, 1);
    stageAround(game, 6, -56, 2.2, 1);
    game.renderer.debrisHold = true;
    game.renderer.setTarget(null);
    settle(game);
    game.renderer.setAltarProgress(12);
    game.relicCount = 12;
    game.player.hearts = 3;
    dustAt(game, rng, 0, 1.4, -56, 3.4, 54);
    game.hud.showWin(284, 12, 3, { watched: 318 });
    queueReady(7);
    return;
  }

  // Unknown scene: fall back to the title rather than a blank frame.
  applyShotScene(game, 'title');
}

function queueReady(frames) {
  let left = frames;
  const tick = () => {
    left -= 1;
    if (left <= 0) {
      window.__shotReady = true;
      document.documentElement.classList.add('shot-ready');
    } else {
      requestAnimationFrame(tick);
    }
  };
  requestAnimationFrame(tick);
}

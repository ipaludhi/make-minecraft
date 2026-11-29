// Game states, the frame loop, and the consequences of the twist: relics, vigil,
// the altar, and the alarm the HUD sounds when the ruin starts to slip.
//
// The loop owns four things the modules must not: when the world is paused, which
// structure the keeper is warned about, what a collapse does to the keeper, and
// when a run has been won or lost.
//
// This pass wires the twist's four new parts together without touching the errand:
//   arena.js     dresses the spawn as a ring already deep in rot and directs its
//                opening collapses;
//   rotfx.js     stages the three stages, the freeze shell and the fall;
//   loot.js      pays every collapse in spoils and opens the arena's vault wall as
//                a shortcut;
//   sightmeter.js replaces the corner SIGHT card with the big central reading.
// A collapse is routed through one place (the rot system's onCollapse), so debris,
// chips, spoils, the shock ripple and the hurt check all stay in step.

import { PLAYER, RELICS_TO_WIN, ROT } from './config.js';
import { createWorld, BLOCK } from './world.js';
import { Player } from './player.js';
import { RotSystem } from './rot.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { makeRng } from './random.js';
import { decorateArena, ArenaDirector } from './arena.js';
import { LootSystem } from './loot.js';
import { RotEffects } from './rotfx.js';
import { SightMeter } from './sightmeter.js';

export class Game {
  constructor(canvas, seed = 1) {
    this.canvas = canvas;
    this.seed = seed;
    this.world = createWorld(seed);

    // The Beggar Ring is built onto the plaza before anything reads the block
    // list, then folded into the world's snapshot so a restart restores it.
    decorateArena(this.world);
    this.world.captureBaseline();

    this.player = new Player(this.world);
    this.input = new Input(canvas);
    this.hud = new Hud();
    this.renderer = new Renderer(canvas, this.world, this.player);
    this.rot = new RotSystem(this.world, this.renderer.camera);
    this.sightmeter = new SightMeter(this.renderer.camera);
    this.loot = new LootSystem(this.renderer);
    this.rotfx = new RotEffects(this);
    this.director = new ArenaDirector(this);
    this.rng = makeRng(seed ^ 0x51ed270b);

    this.state = 'title';
    this.time = 0;
    this.relicCount = 0;
    this.warning = '';
    this.spawnAccum = 0;
    this.last = 0;
    this.shotState = null;
    this.frozenCount = 0;

    this.sightmeter.show(false);
    this.loot.onMessage = (text, kind) => this.hud.toast(text, kind, 2.5);
    this.loot.registerShortcut({
      id: 'arena-vault',
      blocks: this.world.arena.vault,
      spot: this.world.arena.vaultSpot,
      count: 12,
      value: 24,
      label: 'THE VAULT WALL FALLS — A SHORTCUT OPENS',
    });

    this.rot.onStage = (block) => {
      this.renderer.markDirty();
      if (block.stage === 2) {
        this.renderer.spawnSpore(block.x, block.y + 0.35, block.z);
      } else if (block.stage === 3) {
        for (let i = 0; i < 3; i++) this.renderer.spawnSpore(block.x, block.y + 0.2, block.z, 0.6);
      }
      this.rotfx.stage(block);
    };

    // Looking back is an event in its own right: a cold shell on the block and a
    // FROZEN banner, so the player learns the gaze is load-bearing immediately.
    this.rot.onFreeze = (block) => {
      if (block.stage >= 2) this.rotfx.freeze(block);
      if (this.sightmeter) this.sightmeter.pulseFreeze(1);
      this.frozenCount += 1;
    };

    this.rot.onCollapse = (block) => {
      this.renderer.markDirty();
      this.renderer.spawnDebris(block, 14, 1);
      for (let i = 0; i < 8; i++) this.renderer.spawnSpore(block.x, block.y, block.z, 1.2);
      this.rotfx.collapse(block);
      this.loot.spawnFromCollapse(block);
      this.rot.rippleFrom(block);
      // Being under the rubble is a real cost: stay out of a falling wall.
      const dx = block.x - this.player.pos.x;
      const dz = block.z - this.player.pos.z;
      const dy = block.y - (this.player.pos.y + 0.9);
      if (dx * dx + dz * dz < 3.2 && Math.abs(dy) < 1.7) this.hurt('falling rubble');
    };

    this.input.onMine = () => this.mine();
    this.input.onPlace = () => this.place();
    this.input.onLockChange = (locked) => {
      if (this.state === 'playing' && !locked) this.pause();
      else if (this.state === 'paused' && locked) this.resume();
    };

    document.getElementById('start').addEventListener('click', () => this.startRun());
    document.getElementById('win-again').addEventListener('click', () => this.startRun());
    document.getElementById('lose-again').addEventListener('click', () => this.startRun());
    document.getElementById('pause-resume').addEventListener('click', () => this.resume());
    this.canvas.addEventListener('click', () => {
      if (this.state === 'paused') this.resume();
      else if (this.state === 'playing' && !this.input.locked) this.input.requestLock();
    });
    window.addEventListener('keydown', (event) => {
      if (event.code === 'KeyR' && (this.state === 'won' || this.state === 'lost')) this.startRun();
    });
    window.addEventListener('resize', () => this.resize());

    this.resize();
    this.poseTitleCamera();
    this.hud.showScreen('title');
    this.hud.setPlayer(this.world.spawn.x, this.world.spawn.z);
    requestAnimationFrame((t) => this.frame(t));
  }

  resize() {
    this.renderer.resize(window.innerWidth, window.innerHeight);
  }

  poseTitleCamera() {
    const camera = this.renderer.camera;
    camera.position.set(10.6, 3.1, 13.2);
    camera.rotation.order = 'YXZ';
    camera.lookAt(-1.5, 4.4, -12);
  }

  syncCamera() {
    const camera = this.renderer.camera;
    camera.position.set(
      this.player.pos.x,
      this.player.eyeY + PLAYER.eye + this.player.bob,
      this.player.pos.z,
    );
    camera.rotation.set(this.player.pitch, this.player.yaw, 0, 'YXZ');
  }

  startRun() {
    this.resetWorld();
    this.state = 'playing';
    this.time = 0;
    this.relicCount = 0;
    this.warning = '';
    this.frozenCount = 0;
    this.input.reset();
    this.input.enabled = true;
    this.hud.showScreen('play');
    this.hud.setPaused(false);
    this.sightmeter.reset();
    this.sightmeter.show(true);
    this.sightmeter.message('STONE HOLDS ONLY WHILE YOU WATCH', 'rot', 2.6);
    this.director.start();
    this.input.requestLock();
  }

  resetWorld() {
    this.world.reset();
    this.rot.reset();
    this.player.hearts = PLAYER.hearts;
    this.player.checkpoint = 0;
    this.player.respawn(false);
    this.player.invuln = 1.4;
    this.renderer.reset();
    this.loot.reset();
    this.rotfx.reset();
    this.loot.hold = false;
    this.director.reset();
    this.hud.setPlayer(this.world.spawn.x, this.world.spawn.z);
  }

  frame(now) {
    const seconds = now / 1000;
    const dt = Math.min(0.05, this.last === 0 ? 0.016 : seconds - this.last);
    this.last = seconds;

    if (this.state === 'playing') {
      this.time += dt;
      this.player.update(dt, this.input);
      this.syncCamera();
      this.rot.update(dt);
      // A chain collapse is queued by the last scan; land it a frame later so a
      // failing wall reads as a sequence, not a single popping frame.
      this.rot.flushChains();
      this.director.update(dt);
      this.loot.update(dt, this.player);
      this.collectRelics();
      this.checkAltar();
      this.emitSpores(dt);
      this.updateWarning();
      this.renderer.setTarget(this.player.pick()?.block ?? null);
      this.hud.setPlayer(this.player.pos.x, this.player.pos.z);
      this.hud.tick(dt);
      this.hud.update({
        relics: this.relicCount,
        hearts: this.player.hearts,
        sight: this.rot.summary,
        yaw: this.player.yaw,
        warning: this.warning,
      });
      this.sightmeter.update({
        sight: this.rot.summary,
        hearts: this.player.hearts,
        score: this.loot.score,
        combo: this.loot.combo,
      }, dt);
      this.rotfx.update(dt, this.rot);
    } else if (this.state === 'title') {
      const camera = this.renderer.camera;
      camera.position.x = 10.6 + Math.sin(seconds * 0.11) * 0.55;
      camera.position.y = 3.1 + Math.sin(seconds * 0.08) * 0.16;
      camera.lookAt(-1.5, 4.3, -12);
      this.rotfx.update(dt, this.rot);
    } else {
      this.hud.tick(dt);
      // A staged screenshot keeps its pickups and rot effects alive, but the
      // player cannot collect anything out of the frame.
      if (this.state === 'shot') {
        this.loot.update(dt, this.player);
        this.rotfx.update(dt, this.rot);
        if (this.shotState) {
          this.sightmeter.update({
            ...this.shotState,
            score: this.loot.score,
            combo: this.loot.combo,
          }, dt);
        }
      }
    }

    this.renderer.update(dt);
    this.renderer.render();
    requestAnimationFrame((t) => this.frame(t));
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.rot.frozen = true;
    this.input.reset();
    this.renderer.setTarget(null);
    this.hud.setPaused(true);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.rot.frozen = false;
    this.hud.setPaused(false);
    this.input.requestLock();
  }

  collectRelics() {
    const centerY = this.player.pos.y + 0.95;
    for (const relic of this.world.relics) {
      if (relic.collected) continue;
      const dx = relic.x - this.player.pos.x;
      const dy = relic.y - centerY;
      const dz = relic.z - this.player.pos.z;
      if (dx * dx + dy * dy + dz * dz < 2.6) {
        relic.collected = true;
        this.relicCount++;
        this.renderer.hideRelic(relic.id);
        for (let i = 0; i < 18; i++) this.renderer.spawnSpore(relic.x, relic.y, relic.z, 1.4);
        this.renderer.setAltarProgress(this.relicCount);
        this.hud.flash('good');
        this.hud.toast(`RELIC ${String(this.relicCount).padStart(2, '0')} / ${RELICS_TO_WIN} RECOVERED`, 'good');
        if (this.relicCount === RELICS_TO_WIN) {
          this.hud.toast('THE ALTAR REMEMBERS — CARRY THEM TO THE CROWN', 'good', 4);
        }
      }
    }
  }

  checkAltar() {
    if (this.relicCount < RELICS_TO_WIN) return;
    const dx = this.world.altar.x - this.player.pos.x;
    const dz = this.world.altar.z - this.player.pos.z;
    if (dx * dx + dz * dz < 8) {
      this.state = 'won';
      this.input.enabled = false;
      this.input.releaseLock();
      this.renderer.setTarget(null);
      this.renderer.setAltarProgress(RELICS_TO_WIN);
      this.sightmeter.show(false);
      for (let i = 0; i < 60; i++) {
        this.renderer.spawnSpore(
          (this.rng.next() - 0.5) * 4,
          1 + this.rng.next() * 6,
          -56 + (this.rng.next() - 0.5) * 4,
          1.6,
        );
      }
      this.hud.flash('good');
      this.hud.showWin(this.time, this.relicCount, this.player.hearts, this.rot.summary);
    }
  }

  emitSpores(dt) {
    this.spawnAccum += dt * ROT.sporeRate;
    while (this.spawnAccum >= 1) {
      this.spawnAccum -= 1;
      const soft = this.rot.soft;
      if (soft.length === 0) break;
      const block = soft[Math.floor(this.rng.next() * soft.length)];
      if (block && block.solid && !block.seen && block.stage > 0) {
        this.renderer.spawnSpore(block.x, block.y, block.z, block.stage * 0.4);
      }
    }
  }

  updateWarning() {
    const summary = this.rot.summary;
    if (summary.crumbling > 0) {
      this.warning = `${(summary.groupName || 'THE RUIN').toUpperCase()} IS GIVING WAY — LOOK AT IT`;
    } else if (summary.groupName && summary.integrity < 0.82) {
      this.warning = `${summary.groupName.toUpperCase()} IS ROTTING OUT OF SIGHT`;
    } else if (summary.decaying > ROT.warnDecaying
      && summary.threat && summary.threat.distance < ROT.warnDistance) {
      this.warning = 'STONE IS SOFTENING CLOSE BY — TURN AROUND';
    } else {
      this.warning = '';
    }
  }

  hurt(reason) {
    if (this.state !== 'playing') return;
    const result = this.player.damage(reason);
    if (result === 'safe') return;
    this.renderer.setTarget(null);
    this.hud.flash('hit');
    if (result === 'dead') {
      this.state = 'lost';
      this.input.enabled = false;
      this.input.releaseLock();
      this.sightmeter.show(false);
      this.hud.showLose(this.time, this.relicCount, `The ${reason} took the last vigil.`);
      return;
    }
    const point = this.world.checkpoints[this.player.checkpoint];
    this.hud.toast(`-1 VIGIL · ${reason.toUpperCase()} · BACK AT ${point.label.toUpperCase()}`, 'bad', 2.4);
    this.syncCamera();
  }

  mine() {
    if (this.state !== 'playing') return;
    const hit = this.player.pick();
    if (!hit) return;
    if (hit.block.sturdy) {
      this.hud.toast('THAT STONE IS LOAD-BEARING', 'bad', 1.4);
      return;
    }
    // Mining is not a free shortcut: the block still falls, its dust still
    // drifts, and its spoils still drop. Only the decay clock is skipped.
    this.rot.collapse(hit.block);
  }

  place() {
    if (this.state !== 'playing') return;
    const hit = this.player.pick();
    if (!hit || !hit.normal) return;
    const x = hit.block.x + hit.normal.x;
    const y = hit.block.y + hit.normal.y;
    const z = hit.block.z + hit.normal.z;
    if (this.world.grid.has(`${x}|${y}|${z}`)) return;
    // Never brick yourself in through your own feet.
    const dx = x - this.player.pos.x;
    const dz = z - this.player.pos.z;
    if (dx * dx + dz * dz < 0.26 && y > this.player.pos.y - 0.1 && y < this.player.pos.y + PLAYER.height) return;
    this.world.addBlock(x, y, z, BLOCK.SOFT, null, false);
    this.renderer.markDirty();
    this.renderer.spawnSpore(x, y + 0.4, z, 0.5);
  }

  // The ?shot= scenes call this: stop the simulation, keep the visuals alive.
  enterShotMode() {
    this.state = 'shot';
    this.input.enabled = false;
    this.input.releaseLock();
    this.rot.frozen = true;
    this.hud.setPaused(false);
    this.renderer.setTarget(null);
    this.sightmeter.show(true);
  }

  // A shot scene hands the meter the reading that belongs on its frame.
  setShotState(state) {
    this.shotState = state;
  }
}

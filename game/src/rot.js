// The one rule: stone holds only while the keeper's eye is on it.
//
// A slice of the soft blocks is re-checked several times a second. A block inside
// the camera's frustum, inside the fog's reach and with a clear voxel line of
// sight is *watched*: its decay clock freezes where it stands. Any other block
// keeps running, drains through three colour stages and finally falls as debris.
// Damage is permanent; being watched again never heals a block, it only stops it
// getting worse. That is the whole game: your gaze is the structure.
//
// This pass lowered every threshold in config's ROT clock, so the same scan is now
// fast enough to read: a block out of sight cracks in about a second and is gone
// in eleven, and a collapse ripples into the bay beside it. The scan itself is
// unchanged in shape, because the ruin's size, not its drama, sets the cost.
//
// Cost control matters here, because a thousand wall blocks must not be raycast
// every frame: the scan walks the block list in slices, budgets its raycasts, and
// measures each block's decay by the real time since its own last check, so a
// slow machine rots the ruin at the same rate as a fast one.

import { ROT } from './config.js';

const T = globalThis.THREE;

function stageFor(decay) {
  if (decay >= ROT.stage3) return 3;
  if (decay >= ROT.stage2) return 2;
  if (decay >= ROT.stage1) return 1;
  return 0;
}

export class RotSystem {
  constructor(world, camera) {
    this.world = world;
    this.camera = camera;
    this.clock = 0;
    this.scanAt = 0;
    this.frozen = false;
    this.cursor = 0;
    this.lastBlockCount = -1;
    this.soft = [];
    this.onStage = null;
    this.onCollapse = null;
    this.onFreeze = null;

    this._frustum = new T.Frustum();
    this._viewProj = new T.Matrix4();
    this._point = new T.Vector3();
    this._camPos = new T.Vector3();

    this.summary = this.blankSummary();
  }

  blankSummary() {
    return {
      decaying: 0,
      crumbling: 0,
      watched: 0,
      unseen: 0,
      threat: null,
      groupId: null,
      groupName: null,
      integrity: 1,
      active: 0,
      worst: 0,
      threats: [],
      standing: 1,
    };
  }

  update(dt) {
    if (this.frozen) return;
    this.clock += dt;
    if (this.clock - this.scanAt < ROT.checkInterval) return;
    this.scan();
  }

  refreshSoftList() {
    this.soft = this.world.blocks.filter((block) => !block.sturdy);
    this.lastBlockCount = this.world.blocks.length;
    if (this.cursor >= this.soft.length) this.cursor = 0;
  }

  scan() {
    this.scanAt = this.clock;
    if (this.world.blocks.length !== this.lastBlockCount) this.refreshSoftList();
    if (this.soft.length === 0) return;

    const camera = this.camera;
    camera.updateMatrixWorld();
    this._viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._viewProj);
    camera.getWorldPosition(this._camPos);

    const count = Math.max(ROT.minSlice, Math.ceil(this.soft.length * ROT.slice));
    let rayBudget = 900;

    for (let i = 0; i < count; i++) {
      const block = this.soft[this.cursor];
      this.cursor = (this.cursor + 1) % this.soft.length;
      if (!block.solid) continue;

      // Stone beyond the keeper's attention is dormant: it neither rots nor is
      // counted, so the far end of the ruin is not rubble before you arrive.
      const ddx = block.x - this._camPos.x;
      const ddy = block.y - this._camPos.y;
      const ddz = block.z - this._camPos.z;
      if (ddx * ddx + ddy * ddy + ddz * ddz > ROT.decayRange * ROT.decayRange) {
        block.dormant = true;
        block.lastCheck = this.clock;
        continue;
      }
      block.dormant = false;

      const gap = block.lastCheck === 0
        ? ROT.checkInterval
        : Math.max(0.01, Math.min(3, this.clock - block.lastCheck));
      block.lastCheck = this.clock;

      // Only blocks that could actually be watched cost a ray. When the slice's
      // budget is spent, leave the rest for the next slice rather than calling
      // them unseen — an unchecked block must never rot for the renderer's sake.
      const canSee = this.inFrustum(block);
      if (canSee) {
        if (rayBudget <= 0) break;
        rayBudget -= 1;
      }
      const seen = canSee && this.isSeen(block);

      if (block.wasSeen === undefined) block.wasSeen = block.seen;
      block.seen = seen;
      if (seen) {
        // Looking back does not heal a block, but it does slam the decay clock
        // shut. The freeze is loud on purpose: it tells the keeper the gaze is
        // load-bearing right now, and the effect layer answers with a cold shell.
        if (block.stage > 0 && !block.wasSeen && this.onFreeze) this.onFreeze(block);
        block.wasSeen = true;
        continue;
      }
      block.wasSeen = false;

      block.decay += gap;
      const stage = stageFor(block.decay);
      if (stage > block.stage) {
        block.stage = stage;
        if (this.onStage) this.onStage(block);
      }
      if (block.decay >= ROT.collapse) this.collapse(block);
    }

    this.measure();
  }

  inFrustum(block) {
    this._point.set(block.x, block.y, block.z);
    return this._frustum.containsPoint(this._point)
      && this._point.distanceTo(this._camPos) < ROT.sightRange;
  }

  // A block is watched if any camera-facing face is in a clear line of sight.
  // A centre ray alone is not enough: in a long wall, each block's centre hides
  // behind the next block at a shallow angle, so a wall you stare straight at
  // would rot. Face centres fix that, and trying every face the keeper can stand
  // on the outward side of also catches corner and edge blocks.
  isSeen(block) {
    this._point.set(block.x, block.y, block.z);
    const distance = this._point.distanceTo(this._camPos);
    if (distance > ROT.sightRange) return false;
    if (!this._frustum.containsPoint(this._point)) return false;
    if (this.visibleAt(block, block.x, block.y, block.z)) return true;

    const cx = this._camPos.x - block.x;
    const cy = this._camPos.y - block.y;
    const cz = this._camPos.z - block.z;

    if (cx > 0.5 && this.visibleAt(block, block.x + 0.5, block.y, block.z)) return true;
    if (cx < -0.5 && this.visibleAt(block, block.x - 0.5, block.y, block.z)) return true;
    if (cy > 0.5 && this.visibleAt(block, block.x, block.y + 0.5, block.z)) return true;
    if (cy < -0.5 && this.visibleAt(block, block.x, block.y - 0.5, block.z)) return true;
    if (cz > 0.5 && this.visibleAt(block, block.x, block.y, block.z + 0.5)) return true;
    if (cz < -0.5 && this.visibleAt(block, block.x, block.y, block.z - 0.5)) return true;
    return false;
  }

  // Voxel walk (Amanatides & Woo) from the eye to a point on the block. Returns
  // true if no other solid cell is entered before the ray reaches that point.
  visibleAt(target, px, py, pz) {
    const ox = this._camPos.x;
    const oy = this._camPos.y;
    const oz = this._camPos.z;
    const dx = px - ox;
    const dy = py - oy;
    const dz = pz - oz;
    const distance = Math.hypot(dx, dy, dz);
    if (distance < 0.05) return true;

    let ix = Math.round(ox);
    let iy = Math.round(oy);
    let iz = Math.round(oz);

    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;
    const deltaX = stepX === 0 ? Infinity : 1 / Math.abs(dx);
    const deltaY = stepY === 0 ? Infinity : 1 / Math.abs(dy);
    const deltaZ = stepZ === 0 ? Infinity : 1 / Math.abs(dz);
    let maxX = stepX === 0 ? Infinity : ((stepX > 0 ? ix + 0.5 : ix - 0.5) - ox) / dx;
    let maxY = stepY === 0 ? Infinity : ((stepY > 0 ? iy + 0.5 : iy - 0.5) - oy) / dy;
    let maxZ = stepZ === 0 ? Infinity : ((stepZ > 0 ? iz + 0.5 : iz - 0.5) - oz) / dz;

    // tMax below is expressed as a fraction of the whole eye-to-point step, so
    // the point itself is at t = 1: stop just short of it.
    const limit = 0.96;
    const maxSteps = Math.min(200, Math.ceil(distance * 3) + 8);

    for (let step = 0; step < maxSteps; step++) {
      let t;
      if (maxX < maxY && maxX < maxZ) {
        ix += stepX;
        t = maxX;
        maxX += deltaX;
      } else if (maxY < maxZ) {
        iy += stepY;
        t = maxY;
        maxY += deltaY;
      } else {
        iz += stepZ;
        t = maxZ;
        maxZ += deltaZ;
      }
      if (t > limit) return true;
      if (ix === target.x && iy === target.y && iz === target.z) return true;
      const other = this.world.grid.get(`${ix}|${iy}|${iz}`);
      if (other !== undefined && other.solid) return false;
    }
    return true;
  }

  // Summarise the ruin for the HUD: how much is going unseen, which named
  // structure is worst off, and where the nearest source of rot is.
  measure() {
    let decaying = 0;
    let crumbling = 0;
    let watched = 0;
    let unseen = 0;
    let standing = 0;
    let total = 0;
    let threat = null;
    let threatDist = Infinity;
    const threats = [];

    const groupScore = new Map();
    for (const block of this.soft) {
      if (block.dormant) continue;
      total++;
      if (!block.solid) continue;
      standing++;
      if (block.seen) {
        watched++;
        continue;
      }
      unseen++;
      if (block.stage === 0) continue;
      decaying++;
      if (block.stage >= 3) crumbling++;
      const dx = block.x - this._camPos.x;
      const dy = block.y - this._camPos.y;
      const dz = block.z - this._camPos.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      const point = {
        x: block.x,
        y: block.y,
        z: block.z,
        distance: Math.sqrt(d2),
        stage: block.stage,
        group: block.group,
      };
      if (d2 < threatDist) {
        threatDist = d2;
        threat = point;
      }
      threats.push(point);
      if (!block.group) continue;
      const score = groupScore.get(block.group) || { score: 0, active: 0, worst: 0 };
      score.score += block.stage * block.stage;
      score.active += 1;
      if (block.stage > score.worst) score.worst = block.stage;
      groupScore.set(block.group, score);
    }

    let worstGroup = null;
    let bestScore = 0;
    for (const [id, score] of groupScore) {
      if (score.score > bestScore) {
        bestScore = score.score;
        worstGroup = this.world.groupState(id);
      }
    }

    this.summary = {
      decaying,
      crumbling,
      watched,
      unseen,
      // The share of the near ruin that is still standing: the HUD's big number.
      standing: total === 0 ? 1 : standing / total,
      threat,
      groupId: worstGroup ? worstGroup.id : null,
      groupName: worstGroup ? worstGroup.name : null,
      integrity: worstGroup ? worstGroup.integrity : 1,
      active: worstGroup ? worstGroup.active : 0,
      worst: bestScore,
      // The three nearest sources of unseen rot, for the screen-edge arrows.
      threats: threats.sort((a, b) => a.distance - b.distance).slice(0, 3),
    };
  }

  collapse(block) {
    if (!block.solid) return;
    block.solid = false;
    block.decay = ROT.collapse;
    block.stage = 3;
    block.seen = false;
    this.world.grid.delete(block.k);
    if (this.onCollapse) this.onCollapse(block);
    if (this.summary.threat && this.summary.threat.x === block.x
      && this.summary.threat.y === block.y && this.summary.threat.z === block.z) {
      this.summary.threat = null;
    }
    this.measure();
  }

  // A collapse is not a quiet event: the shock hurries the rot in every soft
  // neighbour, so one wall giving way can take the next bay with it. This is
  // the spread the keeper sees, and the reason looking away is a real choice.
  //
  // The hurry is always capped just short of collapse. Letting the shock itself
  // finish a block turns one fall into a chain reaction that can eat the whole
  // near plaza in a few seconds — measured, the opening ring lost 1,200 blocks
  // in four. Capped, a neighbour is left on the brink and the next scan or two
  // drops it: the spread is visible and still a warning, not an avalanche.
  rippleFrom(source, radius = 3.0, amount = ROT.ripple) {
    const ceiling = ROT.collapse - 1.0;
    for (const block of this.soft) {
      if (!block.solid || block === source) continue;
      const dx = block.x - source.x;
      const dy = block.y - source.y;
      const dz = block.z - source.z;
      if (dx * dx + dy * dy + dz * dz > radius * radius) continue;
      if (block.decay >= ceiling) continue;
      block.decay = Math.min(ceiling, block.decay + amount);
      const stage = stageFor(block.decay);
      if (stage > block.stage) {
        block.stage = stage;
        if (this.onStage) this.onStage(block);
      }
    }
  }

  // Kept as the frame loop's hook: nothing is queued any more, because a ripple
  // can no longer cause a collapse, but the game still calls it so the loop reads
  // the same if the pacing changes again.
  flushChains() {
    this.pending = [];
  }

  // Direct control for the ?shot= scenes and for a restart.
  setStage(block, stage) {
    block.decay = [0, ROT.stage1, ROT.stage2, ROT.stage3][stage] ?? 0;
    block.stage = stage;
    block.lastCheck = this.clock;
  }

  reset() {
    this.clock = 0;
    this.scanAt = 0;
    this.cursor = 0;
    this.lastBlockCount = -1;
    this.frozen = false;
    this.pending = [];
    this.summary = this.blankSummary();
    for (const block of this.world.blocks) block.chained = false;
  }
}

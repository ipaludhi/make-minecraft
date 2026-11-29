// The keeper: a first-person capsule that walks the ruin, climbs a single course
// of stone, jumps, mines and places. Physics is axis-separated AABB against the
// block grid, so a missing plank is a real hole in the path and a rotten pillar
// really is gone. Picking uses a voxel walk rather than samples, so the reticle
// names exactly the block under it.
//
// The keeper now wakes inside the Beggar Ring (arena.js), a couple of paces from
// a pier that is already collapsing, so the spawn point is unchanged but the
// first steps have stone on every side until the north passage is reached.

import { PLAYER } from './config.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = { ...world.spawn };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.hearts = PLAYER.hearts;
    this.invuln = 0;
    this.checkpoint = 0;
    this.walkPhase = 0;
    this.bob = 0;
    this.eyeY = this.pos.y;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.deathReason = '';
  }

  respawn(atCheckpoint = false) {
    if (atCheckpoint) {
      const point = this.world.checkpoints[this.checkpoint];
      this.pos = { x: point.x, y: point.y, z: point.z };
    } else {
      this.pos = { ...this.world.spawn };
      this.checkpoint = 0;
    }
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.eyeY = this.pos.y;
    this.bob = 0;
    this.invuln = 1.3;
  }

  update(dt, input) {
    const look = input.consumeLook();
    this.yaw -= look.x * 0.0022;
    this.pitch -= look.y * 0.0022;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    this.invuln = Math.max(0, this.invuln - dt);

    // ---- horizontal intent
    const move = input.enabled ? input.moveAxis() : { x: 0, z: 0, run: false };
    const speed = move.run ? PLAYER.run : PLAYER.walk;
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    let wishX = forwardX * -move.z + rightX * move.x;
    let wishZ = forwardZ * -move.z + rightZ * move.x;
    const wishLength = Math.hypot(wishX, wishZ);
    if (wishLength > 0.0001) {
      wishX /= wishLength;
      wishZ /= wishLength;
      this.vel.x += wishX * PLAYER.accel * dt;
      this.vel.z += wishZ * PLAYER.accel * dt;
    } else {
      const damp = Math.max(0, 1 - PLAYER.friction * dt);
      this.vel.x *= damp;
      this.vel.z *= damp;
    }
    const horizontal = Math.hypot(this.vel.x, this.vel.z);
    if (horizontal > speed) {
      this.vel.x = (this.vel.x / horizontal) * speed;
      this.vel.z = (this.vel.z / horizontal) * speed;
    }

    // ---- jump, with a little coyote time so a ledge edge is forgiving
    if (input.enabled && input.takeJump()) this.jumpBuffer = 0.14;
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.onGround) this.coyote = PLAYER.coyote;
    else this.coyote = Math.max(0, this.coyote - dt);
    if (this.jumpBuffer > 0 && (this.onGround || this.coyote > 0)) {
      this.vel.y = PLAYER.jump;
      this.onGround = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
    }

    this.vel.y -= PLAYER.gravity * dt;

    // ---- separate axes, each with a single-course step-up
    const nx = this.pos.x + this.vel.x * dt;
    if (!this.collides(nx, this.pos.y, this.pos.z)) {
      this.pos.x = nx;
    } else if (!this.tryStep(nx, this.pos.z)) {
      this.vel.x = 0;
    }
    const nz = this.pos.z + this.vel.z * dt;
    if (!this.collides(this.pos.x, this.pos.y, nz)) {
      this.pos.z = nz;
    } else if (!this.tryStep(this.pos.x, nz)) {
      this.vel.z = 0;
    }

    // ---- vertical
    const fallingFast = this.vel.y < -PLAYER.hardLanding;
    const ny = this.pos.y + this.vel.y * dt;
    if (!this.collides(this.pos.x, ny, this.pos.z)) {
      this.pos.y = ny;
      this.onGround = false;
    } else {
      if (this.vel.y < 0) {
        this.onGround = true;
        if (fallingFast) this.damage('a hard landing');
      }
      this.vel.y = 0;
    }
    // A probe just under the feet keeps the keeper grounded on a lip. Only while
    // descending: mid-jump the probe still overlaps the course below for a frame
    // and would hand back the jump it just spent.
    if (this.vel.y <= 0 && this.collides(this.pos.x, this.pos.y - 0.06, this.pos.z)) {
      this.onGround = true;
    }

    // ---- gait and camera smoothing
    this.walkPhase += horizontal * dt;
    const bobAmount = this.onGround ? Math.min(1, horizontal / PLAYER.walk) : 0;
    this.bob = Math.sin(this.walkPhase * 2.1) * 0.05 * bobAmount;
    const eyeGap = this.pos.y - this.eyeY;
    this.eyeY += eyeGap * Math.min(1, dt * 15);
    if (Math.abs(eyeGap) < 0.002) this.eyeY = this.pos.y;

    // Checkpoints are claimed by reaching the next room, never by walking back.
    if (this.pos.z < -41 && this.checkpoint < 2) this.checkpoint = 2;
    else if (this.pos.z < -19 && this.checkpoint < 1) this.checkpoint = 1;

    if (this.pos.y < PLAYER.ravineY) this.damage('the ravine');
  }

  // Lift onto the top of a single block when a step is what stopped us.
  tryStep(x, z) {
    if (!this.onGround) return false;
    const raised = this.pos.y + 1;
    if (this.collides(x, raised, z)) return false;
    if (this.collides(this.pos.x, raised, this.pos.z)) return false;
    this.pos.y = raised;
    this.pos.x = x;
    this.pos.z = z;
    this.onGround = true;
    return true;
  }

  collides(px, py, pz) {
    const r = PLAYER.radius;
    const x0 = Math.ceil(px - r - 0.5);
    const x1 = Math.floor(px + r + 0.5);
    const y0 = Math.ceil(py + 0.04 - 0.5);
    const y1 = Math.floor(py + PLAYER.height - 0.04 - 0.5);
    const z0 = Math.ceil(pz - r - 0.5);
    const z1 = Math.floor(pz + r + 0.5);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          const block = this.world.grid.get(`${x}|${y}|${z}`);
          if (block !== undefined && block.solid) return true;
        }
      }
    }
    return false;
  }

  // Walk the voxel grid from the eye along the view ray. The first solid cell is
  // the target; the face it was entered through gives the placement normal.
  pick() {
    const dir = this.forward();
    const ox = this.pos.x;
    const oy = this.pos.y + PLAYER.eye;
    const oz = this.pos.z;

    let ix = Math.round(ox);
    let iy = Math.round(oy);
    let iz = Math.round(oz);

    const stepX = dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0;
    const stepY = dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0;
    const stepZ = dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0;
    const deltaX = stepX === 0 ? Infinity : 1 / Math.abs(dir.x);
    const deltaY = stepY === 0 ? Infinity : 1 / Math.abs(dir.y);
    const deltaZ = stepZ === 0 ? Infinity : 1 / Math.abs(dir.z);
    let maxX = stepX === 0 ? Infinity : ((stepX > 0 ? ix + 0.5 : ix - 0.5) - ox) / dir.x;
    let maxY = stepY === 0 ? Infinity : ((stepY > 0 ? iy + 0.5 : iy - 0.5) - oy) / dir.y;
    let maxZ = stepZ === 0 ? Infinity : ((stepZ > 0 ? iz + 0.5 : iz - 0.5) - oz) / dir.z;

    const start = this.world.grid.get(`${ix}|${iy}|${iz}`);
    if (start && start.solid) {
      return { block: start, normal: { x: -stepX, y: -stepY, z: -stepZ }, distance: 0 };
    }

    for (let guard = 0; guard < 90; guard++) {
      let t;
      let axis = 0;
      if (maxX < maxY && maxX < maxZ) {
        ix += stepX;
        t = maxX;
        maxX += deltaX;
        axis = 1;
      } else if (maxY < maxZ) {
        iy += stepY;
        t = maxY;
        maxY += deltaY;
        axis = 2;
      } else {
        iz += stepZ;
        t = maxZ;
        maxZ += deltaZ;
        axis = 3;
      }
      if (t > PLAYER.reach) return null;
      const block = this.world.grid.get(`${ix}|${iy}|${iz}`);
      if (block !== undefined && block.solid) {
        const normal = axis === 1
          ? { x: -stepX, y: 0, z: 0 }
          : axis === 2
            ? { x: 0, y: -stepY, z: 0 }
            : { x: 0, y: 0, z: -stepZ };
        return { block, normal, distance: t };
      }
    }
    return null;
  }

  forward() {
    const cos = Math.cos(this.pitch);
    return {
      x: -Math.sin(this.yaw) * cos,
      y: Math.sin(this.pitch),
      z: -Math.cos(this.yaw) * cos,
    };
  }

  damage(reason) {
    if (this.invuln > 0) return 'safe';
    this.hearts -= 1;
    this.invuln = PLAYER.hurtCooldown;
    this.deathReason = reason;
    if (this.hearts <= 0) return 'dead';
    this.respawn(true);
    return 'hurt';
  }
}

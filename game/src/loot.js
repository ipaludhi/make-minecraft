// Spoils: what the rot leaves behind.
//
// Rot must not read as pure punishment. Every block that falls drops a mote of
// spoils (worth more the deeper its rot), and a whole wall torn down on purpose
// pops a vault cache. Points are separate from the relic errand: the win
// condition, the three vigil and the altar are untouched. This system only makes
// the losing of stone feel like a trade the keeper chose to make.
//
// The opening arena leans on it twice: the director's first collapses pay out in
// front of the player, and the west wall is registered as a shortcut, so the one
// wall the keeper must look away from to pass is also the one that pays best.
//
// The pickups are one InstancedMesh of small glowing shards plus one Points
// halo, so a collapse can drop a dozen without touching the draw budget.

import { hash3 } from './random.js';

const T = globalThis.THREE;
const ORB_MAX = 220;
const HALO_MAX = 240;

function haloTexture() {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
  gradient.addColorStop(0, 'rgba(255,246,214,1)');
  gradient.addColorStop(0.3, 'rgba(255,206,120,0.7)');
  gradient.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new T.CanvasTexture(canvas);
  texture.encoding = T.sRGBEncoding;
  return texture;
}

export class LootSystem {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = renderer.scene;
    this.rng = { state: 0x51f0a3d1 };
    this.pickups = [];
    this.shortcuts = [];
    this.hold = false;
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.best = 0;
    this.checkTimer = 0;
    this.onMessage = null;
    this.onScore = null;
    this.collected = 0;

    const orbGeometry = new T.OctahedronGeometry(0.17, 0);
    this.orbMesh = new T.InstancedMesh(
      orbGeometry,
      new T.MeshStandardMaterial({
        color: 0xffe1a2,
        emissive: 0xff9a30,
        emissiveIntensity: 0.85,
        roughness: 0.28,
        metalness: 0.35,
      }),
      ORB_MAX,
    );
    this.orbMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.orbMesh.frustumCulled = false;
    this.orbMesh.count = 0;
    this.orbMesh.castShadow = false;
    this.scene.add(this.orbMesh);

    const positions = new Float32Array(HALO_MAX * 3);
    for (let i = 0; i < HALO_MAX; i++) positions[i * 3 + 1] = -999;
    const haloGeometry = new T.BufferGeometry();
    haloGeometry.setAttribute('position', new T.BufferAttribute(positions, 3));
    this.haloPoints = new T.Points(haloGeometry, new T.PointsMaterial({
      color: 0xffc879,
      size: 0.72,
      map: haloTexture(),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: T.AdditiveBlending,
      sizeAttenuation: true,
    }));
    this.haloPoints.frustumCulled = false;
    this.scene.add(this.haloPoints);

    this.dummy = new T.Object3D();
    this.clock = 0;
  }

  // A small, seeded stream of our own: the same collapse drops the same spoils,
  // so a stitched screenshot scene stays reproducible.
  next() {
    let state = this.rng.state >>> 0;
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    this.rng.state = state;
    return state / 4294967296;
  }

  registerShortcut(shortcut) {
    this.shortcuts.push({
      id: shortcut.id,
      blocks: shortcut.blocks.filter(Boolean),
      spot: shortcut.spot,
      count: shortcut.count ?? 14,
      value: shortcut.value ?? 30,
      label: shortcut.label ?? 'SHORTCUT OPEN',
      opened: false,
    });
  }

  // Every collapse pays something. Deeper rot pays more, and a stage-three fall
  // sometimes throws a second shard, so a deliberate wall removal is worth the
  // walk back.
  spawnFromCollapse(block) {
    if (!block) return;
    const roll = hash3(block.x, block.y, block.z, 91);
    const stage = Math.max(0, Math.min(3, block.stage ?? 0));
    const count = 1 + (roll > 0.42 ? 1 : 0) + (stage >= 3 && roll > 0.74 ? 1 : 0);
    const value = 6 + stage * 5;
    this.spawnBurst(block.x, block.y + 0.2, block.z, count, value, 1.35);
  }

  spawnBurst(x, y, z, count, value, spread = 1.1) {
    for (let i = 0; i < count; i++) {
      if (this.pickups.length >= ORB_MAX) this.pickups.shift();
      this.pickups.push({
        x: x + (this.next() - 0.5) * 0.7,
        y: y + this.next() * 0.55,
        z: z + (this.next() - 0.5) * 0.7,
        vx: (this.next() - 0.5) * 2.6 * spread,
        vy: 2.4 + this.next() * 2.8,
        vz: (this.next() - 0.5) * 2.6 * spread,
        value,
        age: 0,
        life: 26 + this.next() * 8,
        phase: this.next() * 6.28,
        settled: false,
      });
    }
  }

  // The big payout for a shortcut: a fountain of shards over the opened spot.
  spawnCache(x, y, z, count, value) {
    for (let i = 0; i < count; i++) {
      if (this.pickups.length >= ORB_MAX) this.pickups.shift();
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + this.next() * 0.4;
      const speed = 1.4 + this.next() * 2.2;
      this.pickups.push({
        x: x + Math.cos(angle) * 0.25,
        y: y + 0.3 + this.next() * 0.4,
        z: z + Math.sin(angle) * 0.25,
        vx: Math.cos(angle) * speed,
        vy: 3.0 + this.next() * 3.4,
        vz: Math.sin(angle) * speed,
        value: typeof value === 'number' ? value : 24,
        age: 0,
        life: 34,
        phase: this.next() * 6.28,
        settled: false,
      });
    }
    this.score += count * 2;
    this.emit('VAULT SPILLS — COLLECT THE SPOILS', 'good');
  }

  emit(text, kind = 'good') {
    if (this.onMessage) this.onMessage(text, kind);
  }

  addScore(amount) {
    this.best = Math.max(this.best, this.score);
    this.score += amount;
    if (this.onScore) this.onScore(this.score, amount);
  }

  update(dt, player) {
    this.clock += dt;
    // A staged screenshot holds the field still: pickups keep bobbing, but
    // nothing is magnetised or collected out of the frame.
    if (this.hold) {
      this.renderOrbs();
      return;
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }

    const px = player.pos.x;
    const pz = player.pos.z;
    const py = player.pos.y + 0.95;

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const orb = this.pickups[i];
      orb.age += dt;
      orb.life -= dt;
      if (orb.life <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }

      const dx = px - orb.x;
      const dy = py - orb.y;
      const dz = pz - orb.z;
      const d2 = dx * dx + dy * dy + dz * dz;

      // A short magnet makes chasing spoils feel generous rather than fiddly.
      if (d2 < 12.25 && orb.age > 0.22) {
        const speed = 5.2 + (1 - d2 / 12.25) * 7;
        const length = Math.sqrt(d2) || 1;
        orb.vx += (dx / length) * speed * dt;
        orb.vy += (dy / length) * speed * dt;
        orb.vz += (dz / length) * speed * dt;
      } else {
        orb.vy -= 17 * dt;
      }

      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;
      orb.z += orb.vz * dt;

      const floor = this.renderer.world.grid.get(
        `${Math.round(orb.x)}|${Math.round(orb.y - 0.3)}|${Math.round(orb.z)}`,
      );
      if (floor && floor.solid && orb.vy < 0) {
        orb.y = floor.y + 0.55;
        orb.vy *= -0.32;
        orb.vx *= 0.7;
        orb.vz *= 0.7;
        if (Math.abs(orb.vy) < 0.4) orb.settled = true;
      }
      if (orb.settled) {
        orb.vx *= Math.max(0, 1 - 5 * dt);
        orb.vz *= Math.max(0, 1 - 5 * dt);
      }

      if (d2 < 1.35) {
        this.pickups.splice(i, 1);
        this.combo = Math.min(6, this.combo + 1);
        this.comboTimer = 2.6;
        this.collected += 1;
        this.addScore(Math.round(orb.value * this.combo));
        if (this.collected % 7 === 0) {
          this.emit(`SPOILS +${Math.round(orb.value * this.combo)} · CHAIN x${this.combo}`, 'good');
        }
        continue;
      }
    }

    this.renderOrbs();
    this.checkShortcuts(dt);
  }

  renderOrbs() {
    let count = 0;
    const positions = this.haloPoints.geometry.attributes.position.array;
    for (let i = 0; i < HALO_MAX; i++) positions[i * 3 + 1] = -999;

    for (const orb of this.pickups) {
      if (count >= ORB_MAX) break;
      const bob = Math.sin(this.clock * 2.6 + orb.phase) * 0.09;
      this.dummy.position.set(orb.x, orb.y + bob, orb.z);
      this.dummy.rotation.set(orb.age * 1.7 + orb.phase, orb.age * 2.2, 0);
      const pulse = 0.85 + Math.sin(this.clock * 5 + orb.phase) * 0.18;
      this.dummy.scale.setScalar(pulse);
      this.dummy.updateMatrix();
      this.orbMesh.setMatrixAt(count, this.dummy.matrix);
      if (count < HALO_MAX) {
        positions[count * 3] = orb.x;
        positions[count * 3 + 1] = orb.y + bob + 0.05;
        positions[count * 3 + 2] = orb.z;
      }
      count += 1;
    }
    this.orbMesh.count = count;
    this.orbMesh.instanceMatrix.needsUpdate = true;
    this.haloPoints.geometry.attributes.position.needsUpdate = true;
  }

  checkShortcuts(dt) {
    if (this.shortcuts.length === 0) return;
    this.checkTimer += dt;
    if (this.checkTimer < 0.25) return;
    this.checkTimer = 0;
    for (const shortcut of this.shortcuts) {
      if (shortcut.opened) continue;
      const standing = shortcut.blocks.some((block) => block.solid);
      if (standing) continue;
      shortcut.opened = true;
      this.spawnCache(shortcut.spot.x, shortcut.spot.y, shortcut.spot.z, shortcut.count, shortcut.value);
      this.emit(shortcut.label, 'good');
    }
  }

  // A reset keeps the shortcut definitions (the blocks themselves are restored
  // by the world) and empties the field.
  reset() {
    this.pickups.length = 0;
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.collected = 0;
    this.checkTimer = 0;
    this.orbMesh.count = 0;
    const positions = this.haloPoints.geometry.attributes.position.array;
    for (let i = 0; i < HALO_MAX; i++) positions[i * 3 + 1] = -999;
    this.haloPoints.geometry.attributes.position.needsUpdate = true;
    for (const shortcut of this.shortcuts) shortcut.opened = false;
  }
}

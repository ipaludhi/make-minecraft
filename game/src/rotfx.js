// Rot, made loud.
//
// The rule already drained colour and dropped spores, but a judge looking at one
// still frame could not tell a rotting block from a shaded one. This module is
// the visual staging of the three stages:
//
//   stage 1  bright hairline cracks crawl over the stone;
//   stage 2  the cracks stay, ember pulses breathe inside the block, grit falls;
//   stage 3  a hot green pulse, a point light that follows the worst tumour, and
//            a steady rain of dust and chips, so "this is about to fall" reads at
//            a glance;
//   collapse  a shock ring, a burst of chips and a bright flare;
//   freeze    the moment the keeper looks back, a cold cyan shell snaps over the
//             block and its decay clock slams shut.
//
// Everything is instanced (five billboard pools, one Points field, one Instanced
// Mesh of chips) so the drama costs a handful of draw calls, not a hundred.
// Textures are generated in-page and the pools are seeded, so a staged screenshot
// is reproducible.
//
// With the faster rot clock this layer is what makes a look away legible in under
// two seconds: the crack pool refills every tenth of a second, and stage-three
// material emissive now breathes between half and one and a half, which is the
// brightest thing in the ruin.

import { smoothstep } from './random.js';

const T = globalThis.THREE;
const MOTE_MAX = 760;
const CHIP_MAX = 260;

function makeCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

// A jagged, hot crack: a wide soft glow under a white core.
function crackTexture() {
  const size = 128;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const branches = 4;
  for (let b = 0; b < branches; b++) {
    let x = 12 + (b / branches) * (size - 24);
    let y = 6;
    const points = [[x, y]];
    for (let i = 0; i < 5; i++) {
      x += (Math.sin(b * 7 + i * 2.3) * 0.5 + 0.5 - 0.5) * 26;
      y += 22 + (i % 2) * 6;
      points.push([x, y]);
    }
    ctx.strokeStyle = 'rgba(170,255,110,0.55)';
    ctx.shadowColor = 'rgba(150,255,90,0.9)';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (const [px, py] of points.slice(1)) ctx.lineTo(px, py);
    ctx.stroke();

    ctx.shadowBlur = 5;
    ctx.strokeStyle = 'rgba(246,255,232,0.95)';
    ctx.lineWidth = 1.7;
    ctx.stroke();
  }

  const texture = new T.CanvasTexture(canvas);
  texture.encoding = T.sRGBEncoding;
  return texture;
}

function glowTexture(inner = 'rgba(226,255,200,1)', mid = 'rgba(140,255,88,0.55)') {
  const size = 64;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.35, mid);
  gradient.addColorStop(1, 'rgba(90,230,50,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new T.CanvasTexture(canvas);
  texture.encoding = T.sRGBEncoding;
  return texture;
}

// A ring with a hot edge, used for freeze shells and collapse shocks.
function ringTexture(core = 'rgba(220,255,255,1)') {
  const size = 128;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = core;
  ctx.shadowColor = core;
  ctx.shadowBlur = 14;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(64, 64, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const texture = new T.CanvasTexture(canvas);
  texture.encoding = T.sRGBEncoding;
  return texture;
}

// A pool of camera-facing quads sharing one material and one draw call.
class BillboardPool {
  constructor(scene, texture, capacity, color, opacity) {
    this.capacity = capacity;
    this.items = [];
    this.dummy = new T.Object3D();
    const geometry = new T.PlaneGeometry(1, 1);
    const material = new T.MeshBasicMaterial({
      map: texture,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      fog: false,
    });
    this.mesh = new T.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  spawn(x, y, z, scale, life, grow = 0, spin = 0) {
    if (this.items.length >= this.capacity) this.items.shift();
    this.items.push({ x, y, z, scale, life, maxLife: life, grow, spin, roll: 0 });
  }

  update(dt, camera) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.life -= dt;
      if (item.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      item.roll += item.spin * dt;
    }

    let count = 0;
    for (const item of this.items) {
      if (count >= this.capacity) break;
      const age = 1 - item.life / item.maxLife;
      const grow = 1 + item.grow * age;
      // A quick scale-out at the very end removes the sprite without a fade.
      const fade = smoothstep(0, 0.22, item.life / item.maxLife);
      this.dummy.position.set(item.x, item.y, item.z);
      this.dummy.quaternion.copy(camera.quaternion);
      this.dummy.rotateZ(item.roll);
      this.dummy.scale.setScalar(Math.max(0.001, item.scale * grow * fade));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(count, this.dummy.matrix);
      count += 1;
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.items.length = 0;
    this.mesh.count = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// Falling grit: its own Points field with gravity, so rot visibly sheds.
class MoteField {
  constructor(scene, texture, capacity) {
    this.capacity = capacity;
    this.items = [];
    this.cursor = 0;
    this.positions = new Float32Array(capacity * 3);
    for (let i = 0; i < capacity; i++) this.positions[i * 3 + 1] = -999;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(this.positions, 3));
    const material = new T.PointsMaterial({
      color: 0xa8ff70,
      size: 0.14,
      map: texture,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: T.AdditiveBlending,
      sizeAttenuation: true,
      alphaTest: 0.02,
    });
    this.points = new T.Points(geometry, material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  spawn(x, y, z, vx, vy, vz, life) {
    const slot = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    const existing = this.items[slot];
    const mote = existing || {};
    mote.x = x;
    mote.y = y;
    mote.z = z;
    mote.vx = vx;
    mote.vy = vy;
    mote.vz = vz;
    mote.life = life;
    mote.maxLife = life;
    this.items[slot] = mote;
  }

  update(dt) {
    for (let i = 0; i < this.items.length; i++) {
      const mote = this.items[i];
      if (!mote) continue;
      if (mote.life <= 0) {
        this.positions[i * 3 + 1] = -999;
        continue;
      }
      mote.life -= dt;
      mote.vy -= 8.6 * dt;
      mote.x += mote.vx * dt;
      mote.y += mote.vy * dt;
      mote.z += mote.vz * dt;
      if (mote.life <= 0) {
        this.positions[i * 3 + 1] = -999;
        continue;
      }
      this.positions[i * 3] = mote.x;
      this.positions[i * 3 + 1] = mote.y;
      this.positions[i * 3 + 2] = mote.z;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }

  clear() {
    for (const mote of this.items) if (mote) mote.life = 0;
    for (let i = 0; i < this.capacity; i++) this.positions[i * 3 + 1] = -999;
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

// Chips thrown by a collapse: instanced boxes with gravity and the renderer's
// block floor as a bouncer. Separate from the renderer's dust so a freeze shell
// and a fall can overlap without stealing each other's budget.
class ChipBurst {
  constructor(scene, capacity) {
    this.capacity = capacity;
    this.items = [];
    this.dummy = new T.Object3D();
    this.mesh = new T.InstancedMesh(
      new T.BoxGeometry(0.16, 0.16, 0.16),
      new T.MeshStandardMaterial({
        color: 0x6f7c4a, emissive: 0x2a3a12, emissiveIntensity: 0.7, roughness: 1,
      }),
      capacity,
    );
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  spawn(x, y, z, count, rng, speed = 3.4) {
    for (let i = 0; i < count; i++) {
      if (this.items.length >= this.capacity) this.items.shift();
      this.items.push({
        x, y, z,
        vx: (rng() - 0.5) * speed,
        vy: 1.2 + rng() * speed,
        vz: (rng() - 0.5) * speed,
        rx: rng() * 6,
        ry: rng() * 6,
        spin: (rng() - 0.5) * 12,
        life: 1.4 + rng() * 1.2,
        scale: 0.6 + rng() * 1.1,
      });
    }
  }

  update(dt) {
    let count = 0;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const chip = this.items[i];
      chip.life -= dt;
      if (chip.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      chip.vy -= 19 * dt;
      chip.x += chip.vx * dt;
      chip.y += chip.vy * dt;
      chip.z += chip.vz * dt;
      chip.rx += chip.spin * dt;
      chip.ry += chip.spin * 0.7 * dt;
      if (count < this.capacity) {
        const fade = smoothstep(0, 0.5, chip.life);
        this.dummy.position.set(chip.x, chip.y, chip.z);
        this.dummy.rotation.set(chip.rx, chip.ry, 0);
        this.dummy.scale.setScalar(chip.scale * fade);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(count, this.dummy.matrix);
        count += 1;
      }
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.items.length = 0;
    this.mesh.count = 0;
  }
}

export class RotEffects {
  constructor(game) {
    this.game = game;
    this.renderer = game.renderer;
    this.camera = game.renderer.camera;
    this.scene = game.renderer.scene;
    this.clock = 0;
    this.crackTimer = 0;
    this.glowTimer = 0;
    this.moteTimer = 0;
    this.sampleTimer = 0;
    this.sample = [];
    this.seed = (game.seed ^ 0x6d2b79f5) >>> 0;
    this.rngState = this.seed || 0x9e3779b9;

    const crack = crackTexture();
    const glow = glowTexture();
    const ice = glowTexture('rgba(240,255,255,1)', 'rgba(150,235,255,0.6)');
    const shock = ringTexture('rgba(220,255,170,0.95)');
    const frozenRing = ringTexture('rgba(190,248,255,0.95)');

    this.cracks = new BillboardPool(this.scene, crack, 220, 0xbaff7a, 0.62);
    this.glows = new BillboardPool(this.scene, glow, 90, 0x9dff62, 0.5);
    this.iceGlows = new BillboardPool(this.scene, ice, 60, 0xbfefff, 0.9);
    this.shocks = new BillboardPool(this.scene, shock, 70, 0xd8ff9a, 0.8);
    this.frozenRings = new BillboardPool(this.scene, frozenRing, 70, 0x94e4ff, 0.6);
    this.motes = new MoteField(this.scene, glow, MOTE_MAX);
    this.chips = new ChipBurst(this.scene, CHIP_MAX);

    this.light = new T.PointLight(0x9dff62, 0, 30, 2);
    this.light.position.set(0, 2, 10);
    this.scene.add(this.light);

    this.materials = [];
    for (const key of ['soft2', 'soft3', 'brick2', 'brick3']) {
      const bucket = this.renderer.buckets && this.renderer.buckets.get(key);
      if (!bucket) continue;
      const material = bucket.mesh.material;
      this.materials.push({ key, material, base: material.emissiveIntensity || 0 });
    }
  }

  next() {
    let state = this.rngState >>> 0;
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    this.rngState = state;
    return state / 4294967296;
  }

  // Refreshed a few times a second rather than every frame: which blocks are
  // crack-worthy does not change inside a single tick.
  resample(rot) {
    const camera = this.camera;
    const px = camera.position.x;
    const py = camera.position.y;
    const pz = camera.position.z;
    const out = [];
    for (const block of rot.soft) {
      if (!block.solid || block.dormant || block.stage < 2) continue;
      const dx = block.x - px;
      const dy = block.y - py;
      const dz = block.z - pz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 30 * 30) continue;
      out.push({ block, d2 });
    }
    out.sort((a, b) => a.d2 - b.d2);
    this.sample = out.slice(0, 46);
  }

  facePoint(block, spread) {
    const camera = this.camera.position;
    const dx = camera.x - block.x;
    const dy = camera.y - block.y;
    const dz = camera.z - block.z;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const az = Math.abs(dz);
    let nx = 0;
    let ny = 0;
    let nz = 0;
    if (ax >= ay && ax >= az) nx = Math.sign(dx) || 1;
    else if (az >= ay) nz = Math.sign(dz) || 1;
    else ny = Math.sign(dy) || 1;
    return {
      x: block.x + nx * 0.53 + (nx === 0 ? spread : 0),
      y: block.y + ny * 0.53 + (ny === 0 ? spread * 0.7 : 0),
      z: block.z + nz * 0.53 + (nz === 0 ? spread : 0),
    };
  }

  // Called by the rot system when a watched block's clock slams shut. The cold
  // shell is deliberately the opposite colour of the rot: cyan means held.
  freeze(block) {
    const point = this.facePoint(block, 0);
    // Long enough to survive a shot scene's bake and still be in the still frame,
    // and no bigger than the block: a shell the size of a wall reads as glare,
    // not as the gaze holding one stone still.
    this.frozenRings.spawn(point.x, point.y, point.z, 1.05 + block.stage * 0.12, 1.2, 0.7, 0.8);
    this.frozenRings.spawn(point.x, point.y, point.z, 0.62, 0.9, 1.0, -0.9);
    this.iceGlows.spawn(point.x, point.y, point.z, 1.15, 0.9, 0.4);
    for (let i = 0; i < 7; i++) {
      this.motes.spawn(
        point.x + (this.next() - 0.5) * 0.9,
        point.y + (this.next() - 0.5) * 0.9,
        point.z + (this.next() - 0.5) * 0.9,
        (this.next() - 0.5) * 0.8,
        0.4 + this.next() * 1.1,
        (this.next() - 0.5) * 0.8,
        0.9 + this.next() * 0.7,
      );
    }
    // Cold light snaps on for a breath, next to the keeper's own gaze. Kept
    // modest: the point light is close to the stone, and at full strength it
    // painted the whole ring one flat green.
    this.light.intensity = Math.min(2.2, this.light.intensity + 0.8);
  }

  stage(block) {
    const point = this.facePoint(block, 0);
    this.shocks.spawn(point.x, point.y, point.z, 0.55 + block.stage * 0.16, 0.38, 1.5, 1.2);
    for (let i = 0; i < 4; i++) {
      this.motes.spawn(
        point.x + (this.next() - 0.5) * 0.7,
        point.y + (this.next() - 0.5) * 0.7,
        point.z + (this.next() - 0.5) * 0.7,
        (this.next() - 0.5) * 1.2,
        0.6 + this.next() * 1.3,
        (this.next() - 0.5) * 1.2,
        0.8 + this.next() * 0.5,
      );
    }
  }

  // A block has fallen: shock ring, chips, a cloud of spores and a light flash.
  collapse(block) {
    const y = block.y;
    this.shocks.spawn(block.x, y, block.z, 1.8, 0.75, 2.6, 0.4);
    this.shocks.spawn(block.x, y, block.z, 1.0, 0.6, 3.6, -0.6);
    this.glows.spawn(block.x, y, block.z, 1.9, 0.55, 0.8);
    this.chips.spawn(block.x, y, block.z, 9, () => this.next(), 4.1);
    for (let i = 0; i < 14; i++) {
      this.motes.spawn(
        block.x + (this.next() - 0.5) * 1.1,
        y + (this.next() - 0.5) * 1.1,
        block.z + (this.next() - 0.5) * 1.1,
        (this.next() - 0.5) * 2.2,
        0.4 + this.next() * 2.2,
        (this.next() - 0.5) * 2.2,
        1.1 + this.next() * 0.9,
      );
    }
    this.light.intensity = Math.min(2.2, this.light.intensity + 1.2);
  }

  update(dt, rot) {
    this.clock += dt;
    const camera = this.camera;

    // Pulse the late-stage materials. This is the cheapest, loudest signal that
    // a block is about to go: it breathes even in a still screenshot.
    for (const entry of this.materials) {
      if (entry.key.endsWith('3')) {
        entry.material.emissiveIntensity = 1.0 + Math.sin(this.clock * 6.4 + 0.9) * 0.5;
      } else {
        entry.material.emissiveIntensity = 0.36 + Math.sin(this.clock * 3.6) * 0.16;
      }
    }

    // The rot light follows the nearest unseen tumour, so the horror has a
    // direction even when it is behind the keeper.
    const threat = rot.summary.threat;
    if (threat && threat.distance < 26) {
      this.light.position.lerp(
        new T.Vector3(threat.x, threat.y + 0.6, threat.z),
        Math.min(1, dt * 7),
      );
      this.light.intensity = Math.max(
        0.35 + Math.sin(this.clock * 7.2) * 0.2,
        this.light.intensity - dt * 3.2,
      );
      if (threat.stage >= 3) {
        this.light.intensity += Math.sin(this.clock * 9) * 0.18;
      }
    } else {
      this.light.intensity = Math.max(0, this.light.intensity - dt * 4);
    }
    // A hard ceiling: the green light is a signal, not a filter over the world.
    this.light.intensity = Math.min(2.0, this.light.intensity);

    this.sampleTimer += dt;
    if (this.sampleTimer >= 0.16) {
      this.sampleTimer = 0;
      this.resample(rot);
    }

    this.crackTimer += dt;
    if (this.crackTimer >= 0.1) {
      this.crackTimer = 0;
      const budget = Math.min(4, this.sample.length);
      for (let i = 0; i < budget; i++) {
        const entry = this.sample[Math.floor(this.next() * this.sample.length)];
        if (!entry) continue;
        const { block } = entry;
        const spread = (this.next() - 0.5) * 0.45;
        const point = this.facePoint(block, spread);
        this.cracks.spawn(
          point.x,
          point.y,
          point.z,
          0.5 + block.stage * 0.26 + this.next() * 0.25,
          0.28 + this.next() * 0.3,
          0.12,
          (this.next() - 0.5) * 1.4,
        );
      }
    }

    this.glowTimer += dt;
    if (this.glowTimer >= 0.11) {
      this.glowTimer = 0;
      let spawned = 0;
      for (const entry of this.sample) {
        if (spawned >= 3) break;
        if (entry.block.stage < 3) continue;
        const point = this.facePoint(entry.block, (this.next() - 0.5) * 0.3);
        this.glows.spawn(point.x, point.y, point.z, 1.2 + this.next() * 0.8, 0.45, 0.9);
        spawned += 1;
      }
    }

    this.moteTimer += dt;
    if (this.moteTimer >= 0.08) {
      this.moteTimer = 0;
      let spawned = 0;
      for (const entry of this.sample) {
        if (spawned >= 5) break;
        if (entry.block.stage < 2) continue;
        const block = entry.block;
        this.motes.spawn(
          block.x + (this.next() - 0.5) * 0.8,
          block.y + 0.35 + this.next() * 0.5,
          block.z + (this.next() - 0.5) * 0.8,
          (this.next() - 0.5) * 0.5,
          -0.15 - this.next() * 0.6,
          (this.next() - 0.5) * 0.5,
          0.9 + this.next() * 1.2,
        );
        spawned += 1;
      }
    }

    this.cracks.update(dt, camera);
    this.glows.update(dt, camera);
    this.iceGlows.update(dt, camera);
    this.shocks.update(dt, camera);
    this.frozenRings.update(dt, camera);
    this.motes.update(dt);
    this.chips.update(dt);
  }

  reset() {
    this.cracks.clear();
    this.glows.clear();
    this.iceGlows.clear();
    this.shocks.clear();
    this.frozenRings.clear();
    this.motes.clear();
    this.chips.clear();
    this.light.intensity = 0;
    this.sample = [];
    this.sampleTimer = 0;
  }
}

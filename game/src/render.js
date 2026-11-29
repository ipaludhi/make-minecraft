// three.js side of SIGHTROT.
//
// All art is generated in-page: masonry courses, a hazy sky, glow sprites, debris
// and spore motes. Every block lives in one InstancedMesh bucket per (kind, decay
// stage), so a stage change is just a matrix moving between buckets — no geometry
// is rebuilt mid-run. Textures and particle bursts draw from seeded streams, so a
// staged screenshot is reproducible.

import {
  STONE_STAGES, BRICK_STAGES, GROUND_COLOR, GROUND_DEEP, PATH_COLOR, RIDGE_COLOR,
  DEBRIS_COLOR, ROT_GLOW, RELIC_COLOR, SKY_TOP, SKY_HORIZON, FOG_COLOR,
  FOG_NEAR, FOG_FAR, COLORS,
} from './config.js';
import { makeRng, hash3, smoothstep } from './random.js';

const T = globalThis.THREE;
const DEBRIS_MAX = 360;
const SPORE_MAX = 820;

// A set of four rough courses, plus pitting and hairline cracks for rot. The
// generator is seeded so two page loads produce the same masonry.
function masonryTexture(rotten, seed) {
  const rng = makeRng(seed);
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c9c9c9';
  ctx.fillRect(0, 0, size, size);

  for (let row = 0; row < 4; row++) {
    const y = row * 32;
    const offset = row % 2 === 0 ? 0 : 32;
    for (let col = -1; col < 3; col++) {
      const x = col * 64 + offset;
      const shade = 186 + Math.floor(rng.next() * 48);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(x + 2, y + 2, 60, 28);
      ctx.fillStyle = 'rgba(70,60,48,0.18)';
      for (let i = 0; i < 9; i++) {
        ctx.fillRect(x + 3 + rng.next() * 56, y + 3 + rng.next() * 24, 2, 2);
      }
    }
    ctx.fillStyle = 'rgba(42,36,30,0.55)';
    ctx.fillRect(0, y, size, 2);
  }

  // Weathered vertical stains, shared by every face of a block.
  ctx.fillStyle = 'rgba(30,26,22,0.3)';
  for (let i = 0; i < 5; i++) ctx.fillRect(rng.next() * size, 0, 1.5, size);
  ctx.strokeStyle = 'rgba(60,55,45,0.3)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(rng.next() * size, rng.next() * size);
    ctx.lineTo(rng.next() * size, rng.next() * size);
    ctx.stroke();
  }

  if (rotten) {
    // Damp pitting and moss creeping out of the joints.
    for (let i = 0; i < 30; i++) {
      const x = rng.next() * size;
      const y = rng.next() * size;
      const r = 2 + rng.next() * 10;
      const blot = ctx.createRadialGradient(x, y, 0, x, y, r);
      blot.addColorStop(0, 'rgba(24,34,14,0.6)');
      blot.addColorStop(0.6, 'rgba(46,60,28,0.32)');
      blot.addColorStop(1, 'rgba(46,60,28,0)');
      ctx.fillStyle = blot;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.strokeStyle = 'rgba(18,24,10,0.55)';
    for (let i = 0; i < 7; i++) {
      let x = rng.next() * size;
      let y = rng.next() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 3; s++) {
        x += (rng.next() - 0.5) * 28;
        y += rng.next() * 18;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  const tex = new T.CanvasTexture(canvas);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.encoding = T.sRGBEncoding;
  tex.anisotropy = 4;
  return tex;
}

// r128 keeps hex colours in sRGB space; convert so output encoding does not wash
// the ruin into beige.
function lit(hex) {
  return new T.Color(hex).convertSRGBToLinear();
}

function dotTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.4, 'rgba(255,255,255,0.65)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new T.CanvasTexture(canvas);
  tex.encoding = T.sRGBEncoding;
  return tex;
}

function glowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,235,180,0.95)');
  gradient.addColorStop(0.35, 'rgba(255,190,90,0.55)');
  gradient.addColorStop(1, 'rgba(255,150,40,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const tex = new T.CanvasTexture(canvas);
  tex.encoding = T.sRGBEncoding;
  return tex;
}

const SKY_VERT = `
  varying vec3 vWorld;
  void main() {
    vWorld = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = `
  uniform vec3 topColor;
  uniform vec3 horizonColor;
  uniform vec3 fogColor;
  varying vec3 vWorld;
  void main() {
    vec3 dir = normalize(vWorld);
    float h = clamp(dir.y * 1.15 + 0.06, 0.0, 1.0);
    vec3 color = mix(horizonColor, topColor, pow(h, 0.62));
    float sun = pow(max(dot(dir, normalize(vec3(-0.42, 0.3, 0.86))), 0.0), 22.0);
    color += vec3(1.0, 0.72, 0.42) * sun * 0.6;
    float band = smoothstep(0.0, 0.24, dir.y) * smoothstep(0.62, 0.18, dir.y);
    color = mix(color, fogColor, band * 0.16);
    float low = smoothstep(-0.18, 0.02, dir.y);
    color = mix(fogColor, color, low * 0.35 + 0.65);
    gl_FragColor = vec4(color, 1.0);
  }
`;

const BUCKETS = [
  { key: 'deep', stage: 0, color: GROUND_DEEP, rotten: false },
  { key: 'sturdy', stage: 0, color: GROUND_COLOR, rotten: false },
  { key: 'path', stage: 0, color: PATH_COLOR, rotten: false },
  { key: 'ridge', stage: 0, color: RIDGE_COLOR, rotten: false },
  { key: 'altar', stage: 0, color: 0xcdb992, rotten: false },
  { key: 'soft0', stage: 0, color: STONE_STAGES[0], rotten: false },
  { key: 'soft1', stage: 1, color: STONE_STAGES[1], rotten: false },
  { key: 'soft2', stage: 2, color: STONE_STAGES[2], rotten: true },
  { key: 'soft3', stage: 3, color: STONE_STAGES[3], rotten: true },
  { key: 'brick0', stage: 0, color: BRICK_STAGES[0], rotten: false },
  { key: 'brick1', stage: 1, color: BRICK_STAGES[1], rotten: false },
  { key: 'brick2', stage: 2, color: BRICK_STAGES[2], rotten: true },
  { key: 'brick3', stage: 3, color: BRICK_STAGES[3], rotten: true },
];

export class Renderer {
  constructor(canvas, world, player) {
    this.canvas = canvas;
    this.world = world;
    this.player = player;
    this.seed = world.seed;
    this.rng = makeRng((world.seed ^ 0x2f6a13d) >>> 0);
    this.clock = 0;
    this.dirty = true;
    this.debris = [];
    this.spores = [];
    this.debrisHold = false;
    this.relicMeshes = [];
    this.altar = null;
    this.target = null;

    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // One device pixel per CSS pixel: the coursing stays crisp at 1280x720 and a
    // screenshot cannot out-resolve the masonry texture.
    this.renderer.setPixelRatio(1);
    this.renderer.outputEncoding = T.sRGBEncoding;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;

    this.scene = new T.Scene();
    this.scene.fog = new T.Fog(lit(FOG_COLOR), FOG_NEAR, FOG_FAR);

    this.camera = new T.PerspectiveCamera(70, 16 / 9, 0.08, 280);
    this.camera.rotation.order = 'YXZ';

    this._buildSky();
    this._buildLights();
    this._buildStone();
    this._buildRelics();
    this._buildAltar();
    this._buildDebris();
    this._buildSpores();
    this._buildTarget();
  }

  _buildSky() {
    const geometry = new T.SphereGeometry(210, 32, 20);
    const material = new T.ShaderMaterial({
      uniforms: {
        topColor: { value: lit(SKY_TOP) },
        horizonColor: { value: lit(SKY_HORIZON) },
        fogColor: { value: lit(FOG_COLOR) },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: T.BackSide,
      depthWrite: false,
      fog: false,
    });
    const sky = new T.Mesh(geometry, material);
    sky.frustumCulled = false;
    this.scene.add(sky);
  }

  _buildLights() {
    this.scene.add(new T.HemisphereLight(0x9fb6c6, 0x2a2419, 0.46));

    const sun = new T.DirectionalLight(0xffd3a0, 1.06);
    sun.position.set(-26, 44, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -34;
    sun.shadow.camera.right = 34;
    sun.shadow.camera.top = 34;
    sun.shadow.camera.bottom = -34;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 150;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;

    const fill = new T.DirectionalLight(0x6f8fa8, 0.24);
    fill.position.set(20, 14, -30);
    this.scene.add(fill);
  }

  _buildStone() {
    const texture = masonryTexture(false, 0x51a7);
    const rotTexture = masonryTexture(true, 0x51a7);
    this.geometry = new T.BoxGeometry(1, 1, 1);
    this.buckets = new Map();
    const capacity = this.world.blocks.length + 512;

    for (const def of BUCKETS) {
      const material = new T.MeshStandardMaterial({
        color: lit(def.color),
        map: def.rotten ? rotTexture : texture,
        roughness: 0.94,
        metalness: 0.02,
      });
      if (def.stage >= 2) {
        // Kept deliberately hot: rotfx.js breathes this every frame, and at 0.65
        // the stage-three stone read as merely shaded in a still. The base is
        // only the floor; the pulse lives in the effects layer.
        material.emissive = lit(def.stage === 3 ? 0x35501a : 0x1a2410);
        material.emissiveIntensity = def.stage === 3 ? 1.0 : 0.36;
      }
      const mesh = new T.InstancedMesh(this.geometry, material, capacity);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.castShadow = def.key !== 'ridge';
      mesh.receiveShadow = def.key !== 'ridge';
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.scene.add(mesh);
      this.buckets.set(def.key, { mesh, blocks: [], stage: def.stage });
    }
    this.dummy = new T.Object3D();
    this.sync();
  }

  _bucketKey(block) {
    if (!block.solid) return null;
    if (block.type === 'altar') return 'altar';
    if (block.type === 'path') return 'path';
    if (block.type === 'ridge') return 'ridge';
    if (block.type === 'soft') return `soft${block.stage}`;
    if (block.type === 'brick') return `brick${block.stage}`;
    if (block.y < 0) return 'deep';
    return 'sturdy';
  }

  markDirty() {
    this.dirty = true;
  }

  // Rebuild every bucket's instance matrices from the world's block list. A
  // stage change only moves a block between buckets, so this is cheap enough to
  // run whenever the ruin changes and never inside the draw call itself.
  sync() {
    for (const bucket of this.buckets.values()) bucket.blocks.length = 0;
    for (const block of this.world.blocks) {
      const key = this._bucketKey(block);
      if (key !== null) this.buckets.get(key).blocks.push(block);
    }
    for (const bucket of this.buckets.values()) {
      const { mesh, blocks, stage } = bucket;
      const count = Math.min(blocks.length, mesh.instanceMatrix.count);
      const tilt = stage === 3 ? 0.17 : stage === 2 ? 0.05 : 0;
      for (let i = 0; i < count; i++) {
        const block = blocks[i];
        const jitter = hash3(block.x, block.y, block.z, 7) - 0.5;
        const sink = stage === 3 ? 0.05 : stage === 2 ? 0.015 : 0;
        this.dummy.position.set(block.x, block.y - sink, block.z);
        this.dummy.rotation.set(tilt * jitter * 2, tilt * jitter, tilt * jitter * 1.5);
        const shrink = stage === 3 ? 0.88 : stage === 2 ? 0.96 : 1;
        this.dummy.scale.set(shrink, stage === 3 ? 0.9 : shrink, shrink);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.dirty = false;
  }

  _buildRelics() {
    const glow = glowTexture();
    const coreGeo = new T.OctahedronGeometry(0.26, 0);
    const shellGeo = new T.OctahedronGeometry(0.42, 0);
    const ringGeo = new T.TorusGeometry(0.54, 0.018, 6, 32);

    this.world.relics.forEach((relic, index) => {
      const group = new T.Group();
      group.position.set(relic.x, relic.y, relic.z);
      const core = new T.Mesh(coreGeo, new T.MeshStandardMaterial({
        color: 0xffdda0, emissive: RELIC_COLOR, emissiveIntensity: 1.4, roughness: 0.35,
      }));
      const shell = new T.LineSegments(
        new T.EdgesGeometry(shellGeo),
        new T.LineBasicMaterial({ color: 0xffe3ae, transparent: true, opacity: 0.5 }),
      );
      const ring = new T.Mesh(ringGeo, new T.MeshBasicMaterial({
        color: 0xffbe6a, transparent: true, opacity: 0.7,
      }));
      ring.rotation.x = Math.PI / 2;
      const sprite = new T.Sprite(new T.SpriteMaterial({
        map: glow, color: 0xffb057, transparent: true, opacity: 0.62,
        depthWrite: false, blending: T.AdditiveBlending,
      }));
      sprite.scale.set(1.7, 1.7, 1);
      group.add(core, shell, ring, sprite);
      group.userData = { core, ring, baseY: relic.y, index };
      this.scene.add(group);
      this.relicMeshes.push(group);
    });
  }

  _buildAltar() {
    const group = new T.Group();
    group.position.set(0, 0, -56);

    const ring = new T.Mesh(
      new T.TorusGeometry(1.55, 0.06, 8, 48),
      new T.MeshStandardMaterial({ color: 0xb9a986, emissive: 0x2b2c22, roughness: 0.6 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 2.45;
    group.add(ring);

    const core = new T.Mesh(
      new T.IcosahedronGeometry(0.38, 0),
      new T.MeshStandardMaterial({ color: 0x9fe4cf, emissive: 0x2f8f7a, emissiveIntensity: 0.9, roughness: 0.3 }),
    );
    core.position.y = 3.0;
    group.add(core);

    const sockets = [];
    const socketGeo = new T.IcosahedronGeometry(0.12, 0);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const socket = new T.Mesh(socketGeo, new T.MeshStandardMaterial({
        color: 0x6d6a58, emissive: 0xffb45c, emissiveIntensity: 0, roughness: 0.5,
      }));
      socket.position.set(Math.cos(angle) * 1.55, 2.45, Math.sin(angle) * 1.55);
      group.add(socket);
      sockets.push(socket);
    }

    const shaft = new T.Mesh(
      new T.CylinderGeometry(0.55, 1.05, 24, 20, 1, true),
      new T.MeshBasicMaterial({
        color: 0xffc46b, transparent: true, opacity: 0, side: T.DoubleSide,
        depthWrite: false, blending: T.AdditiveBlending,
      }),
    );
    shaft.position.y = 13;
    group.add(shaft);

    const glow = new T.Sprite(new T.SpriteMaterial({
      map: glowTexture(), color: 0xffc46b, transparent: true, opacity: 0,
      depthWrite: false, blending: T.AdditiveBlending,
    }));
    glow.position.y = 3.0;
    glow.scale.set(5.2, 5.2, 1);
    group.add(glow);

    this.scene.add(group);
    this.altar = { group, ring, core, sockets, shaft, glow, progress: 0 };
  }

  // One socket per relic; the last one lights the shaft over the crown, so the
  // altar's progress is legible from anywhere in the court.
  setAltarProgress(count) {
    if (!this.altar) return;
    const lit = Math.max(0, Math.min(12, Math.round(count)));
    this.altar.progress = lit;
    this.altar.sockets.forEach((socket, i) => {
      socket.material.emissiveIntensity = i < lit ? 1.5 : 0;
      socket.material.color.setHex(i < lit ? 0xffcf8a : 0x6d6a58);
    });
    this.altar.core.material.emissiveIntensity = 0.8 + lit * 0.12;
    this.altar.glow.material.opacity = lit * 0.028;
    this.altar.shaft.material.opacity = lit === 12 ? 0.22 : lit * 0.007;
  }

  _buildDebris() {
    this.debrisMesh = new T.InstancedMesh(
      new T.BoxGeometry(0.2, 0.2, 0.2),
      new T.MeshStandardMaterial({ color: lit(DEBRIS_COLOR), roughness: 1 }),
      DEBRIS_MAX,
    );
    this.debrisMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.debrisMesh.count = 0;
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.castShadow = true;
    this.scene.add(this.debrisMesh);
    this.debrisDummy = new T.Object3D();
  }

  _buildSpores() {
    const positions = new Float32Array(SPORE_MAX * 3);
    for (let i = 0; i < SPORE_MAX; i++) positions[i * 3 + 1] = -999;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
    const material = new T.PointsMaterial({
      color: lit(ROT_GLOW), size: 0.17, map: dotTexture(), transparent: true, opacity: 0.82,
      depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true, alphaTest: 0.02,
    });
    this.sporePoints = new T.Points(geometry, material);
    this.sporePoints.frustumCulled = false;
    this.scene.add(this.sporePoints);
    this.sporeCursor = 0;
  }

  // A thin outline around whatever the reticle is on, so mining and placing are
  // never a guess.
  _buildTarget() {
    const edges = new T.EdgesGeometry(new T.BoxGeometry(1.006, 1.006, 1.006));
    const material = new T.LineBasicMaterial({
      color: COLORS.highlight, transparent: true, opacity: 0.5, depthTest: true,
    });
    this.targetLine = new T.LineSegments(edges, material);
    this.targetLine.visible = false;
    this.scene.add(this.targetLine);
  }

  setTarget(block) {
    if (!block || !block.solid) {
      this.target = null;
      this.targetLine.visible = false;
      return;
    }
    this.target = block;
    this.targetLine.visible = true;
    this.targetLine.position.set(block.x, block.y, block.z);
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  spawnDebris(block, amount = 9, force = 1) {
    for (let i = 0; i < amount; i++) {
      if (this.debris.length >= DEBRIS_MAX) this.debris.shift();
      this.debris.push({
        x: block.x + (this.rng.next() - 0.5) * 0.7,
        y: block.y + (this.rng.next() - 0.5) * 0.7,
        z: block.z + (this.rng.next() - 0.5) * 0.7,
        vx: (this.rng.next() - 0.5) * 3.6 * force,
        vy: this.rng.next() * 3.8 + 0.8,
        vz: (this.rng.next() - 0.5) * 3.6 * force,
        rx: this.rng.next() * 6,
        ry: this.rng.next() * 6,
        spin: (this.rng.next() - 0.5) * 9,
        life: 2.4 + this.rng.next() * 1.5,
        scale: 0.5 + this.rng.next() * 0.95,
      });
    }
  }

  spawnSpore(x, y, z, power = 1) {
    const index = this.sporeCursor;
    this.sporeCursor = (this.sporeCursor + 1) % SPORE_MAX;
    if (this.spores.length <= index) this.spores[index] = { life: 0, vx: 0, vy: 0, vz: 0 };
    const spore = this.spores[index];
    spore.x = x + (this.rng.next() - 0.5) * 0.95;
    spore.y = y + (this.rng.next() - 0.5) * 0.95;
    spore.z = z + (this.rng.next() - 0.5) * 0.95;
    spore.vx = (this.rng.next() - 0.5) * 0.55;
    spore.vy = 0.3 + this.rng.next() * 0.6 * power;
    spore.vz = (this.rng.next() - 0.5) * 0.55;
    spore.life = 1.5 + this.rng.next() * 1.7;
    const positions = this.sporePoints.geometry.attributes.position.array;
    positions[index * 3] = spore.x;
    positions[index * 3 + 1] = spore.y;
    positions[index * 3 + 2] = spore.z;
    this.sporePoints.geometry.attributes.position.needsUpdate = true;
  }

  hideRelic(index) {
    const group = this.relicMeshes[index];
    if (group) group.visible = false;
  }

  // Put the scene back the way a fresh run finds it, without rebuilding meshes.
  reset() {
    this.debris.length = 0;
    this.debrisMesh.count = 0;
    const positions = this.sporePoints.geometry.attributes.position.array;
    for (let i = 0; i < SPORE_MAX; i++) {
      const spore = this.spores[i];
      if (spore) spore.life = 0;
      positions[i * 3 + 1] = -999;
    }
    this.sporePoints.geometry.attributes.position.needsUpdate = true;
    for (const group of this.relicMeshes) group.visible = true;
    this.setAltarProgress(0);
    this.setTarget(null);
    this.debrisHold = false;
    this.markDirty();
    this.sync();
  }

  update(dt) {
    this.clock += dt;
    if (this.dirty) this.sync();

    for (const [i, group] of this.relicMeshes.entries()) {
      if (!group.visible) continue;
      const relic = this.world.relics[i];
      group.position.y = relic.y + Math.sin(this.clock * 2 + i) * 0.11;
      group.rotation.y += dt * 1.1;
      group.userData.ring.rotation.z += dt * 1.7;
      group.userData.core.material.emissiveIntensity = 1.25 + Math.sin(this.clock * 3 + i) * 0.22;
    }

    if (this.altar) {
      this.altar.core.rotation.y += dt * 0.7;
      this.altar.core.rotation.x += dt * 0.25;
      this.altar.ring.rotation.z += dt * 0.25;
      this.altar.core.position.y = 3.0 + Math.sin(this.clock * 1.8) * 0.06;
      if (this.altar.progress === 12) {
        this.altar.glow.material.opacity = 0.34 + Math.sin(this.clock * 2.2) * 0.07;
      }
    }

    if (this.targetLine.visible) {
      this.targetLine.material.opacity = 0.38 + Math.sin(this.clock * 5) * 0.14;
    }

    // Debris: gravity, a soft bounce off the block below, and a fade in the last
    // second of life so a collapse leaves dust rather than vanishing cubes.
    let debrisCount = 0;
    if (!this.debrisHold) {
      for (let i = this.debris.length - 1; i >= 0; i--) {
        const piece = this.debris[i];
        piece.life -= dt;
        if (piece.life <= 0) {
          this.debris.splice(i, 1);
          continue;
        }
        piece.vy -= 20 * dt;
        piece.x += piece.vx * dt;
        piece.y += piece.vy * dt;
        piece.z += piece.vz * dt;
        const floorBlock = this.world.grid.get(`${Math.round(piece.x)}|${Math.round(piece.y - 0.6)}|${Math.round(piece.z)}`);
        if (floorBlock && piece.vy < 0) {
          piece.y = floorBlock.y + 0.6;
          piece.vy *= -0.26;
          piece.vx *= 0.62;
          piece.vz *= 0.62;
        }
        piece.rx += piece.spin * dt;
        piece.ry += piece.spin * 0.6 * dt;
      }
    }
    for (const piece of this.debris) {
      const fade = smoothstep(0, 1, piece.life);
      this.debrisDummy.position.set(piece.x, piece.y, piece.z);
      this.debrisDummy.rotation.set(piece.rx, piece.ry, 0);
      this.debrisDummy.scale.setScalar(piece.scale * fade);
      this.debrisDummy.updateMatrix();
      if (debrisCount < DEBRIS_MAX) this.debrisMesh.setMatrixAt(debrisCount++, this.debrisDummy.matrix);
    }
    this.debrisMesh.count = debrisCount;
    this.debrisMesh.instanceMatrix.needsUpdate = true;

    // Spores
    const positions = this.sporePoints.geometry.attributes.position.array;
    for (let i = 0; i < SPORE_MAX; i++) {
      const spore = this.spores[i];
      if (!spore) continue;
      if (spore.life <= 0) {
        positions[i * 3 + 1] = -999;
        continue;
      }
      if (!this.debrisHold) {
        spore.life -= dt;
        spore.x += spore.vx * dt;
        spore.y += spore.vy * dt;
        spore.z += spore.vz * dt;
        spore.vy += Math.sin(this.clock * 2 + i) * dt * 0.3;
      }
      positions[i * 3] = spore.x;
      positions[i * 3 + 1] = spore.y;
      positions[i * 3 + 2] = spore.z;
    }
    this.sporePoints.geometry.attributes.position.needsUpdate = true;

    // The sun's shadow box follows the keeper, so every room is lit the same.
    this.sun.position.set(this.player.pos.x - 26, 44, this.player.pos.z + 18);
    this.sun.target.position.set(this.player.pos.x, 0, this.player.pos.z);
    this.sun.target.updateMatrixWorld();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

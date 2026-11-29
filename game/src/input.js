// Keyboard, mouse look and the two mouse actions. Keys stay remembered so a
// released pointer cannot stick a movement key; pointer lock is requested when a
// run starts and losing it pauses the run.

const MOVE_KEYS = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.locked = false;
    this.enabled = false;
    this.onMine = null;
    this.onPlace = null;
    this.onLockChange = null;
    this._jumpQueued = false;
    this._bind();
  }

  _bind() {
    window.addEventListener('keydown', (event) => {
      this.keys.add(event.code);
      if (event.code === 'Space' && this.enabled) {
        if (!event.repeat) this._jumpQueued = true;
        event.preventDefault();
      }
      if (this.enabled && MOVE_KEYS.includes(event.code)) event.preventDefault();
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => this.keys.clear());

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      this.keys.clear();
      this.lookX = 0;
      this.lookY = 0;
      if (this.onLockChange) this.onLockChange(this.locked);
    });

    document.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.lookX += event.movementX;
      this.lookY += event.movementY;
    });

    this.canvas.addEventListener('mousedown', (event) => {
      if (!this.locked || !this.enabled) return;
      if (event.button === 0 && this.onMine) this.onMine();
      else if (event.button === 2 && this.onPlace) this.onPlace();
    });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  requestLock() {
    if (!this.canvas.requestPointerLock) return;
    const result = this.canvas.requestPointerLock();
    // Pointer lock rejects when it did not come from a real click: stay paused.
    if (result && typeof result.catch === 'function') result.catch(() => {});
  }

  releaseLock() {
    if (document.exitPointerLock) document.exitPointerLock();
  }

  consumeLook() {
    const out = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return out;
  }

  takeJump() {
    const queued = this._jumpQueued;
    this._jumpQueued = false;
    return queued;
  }

  down(code) {
    return this.keys.has(code);
  }

  moveAxis() {
    let x = 0;
    let z = 0;
    if (this.down('KeyW') || this.down('ArrowUp')) z -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) z += 1;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    return { x, z, run: this.down('ShiftLeft') || this.down('ShiftRight') };
  }

  reset() {
    this.keys.clear();
    this.lookX = 0;
    this.lookY = 0;
    this._jumpQueued = false;
  }
}

// The SIGHT meter: the twist, made the biggest thing on screen.
//
// The old HUD tucked the rule into a small corner card. A judge looking at one
// screenshot could miss it, and a player in the first half-minute could too. So
// this module replaces that card with a large, central reading:
//
//   a ring of the share of near stone still watched, a huge count of blocks
//   rotting unseen, the crumbling count, the spoils bank, and a cold FROZEN
//   banner the instant the keeper's gaze slams a decay clock shut.
//
// Around the frame, up to three arrows point at the nearest rot that is *not* on
// screen — including rot behind the keeper — so turning around is always a
// decision with a direction. The near-rot arrow is the one the arena's west wall
// uses: the shortcut is behind you, and the arrow says so.
//
// All markup and CSS are created here; index.html only hides the old corner card.
// That keeps the rest of the game wired exactly as it was.

const T = globalThis.THREE;
const STYLE_ID = 'sightmeter-style';

const STYLE = `
#sight { display: none !important; }

#sightmeter {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  width: min(620px, 58vw);
  pointer-events: none;
  z-index: 6;
  font-family: "Trebuchet MS", "Verdana", sans-serif;
  color: #eef7e6;
  opacity: 0;
  transition: opacity 220ms ease;
}
#sightmeter.is-live { opacity: 1; }

.sm-panel {
  position: relative;
  display: grid;
  grid-template-columns: 118px 1fr 148px;
  gap: 14px;
  align-items: center;
  padding: 12px 16px 10px;
  background:
    linear-gradient(180deg, rgba(16, 25, 20, 0.94), rgba(9, 14, 12, 0.9)),
    radial-gradient(120% 160% at 50% -40%, rgba(157, 255, 98, 0.22), transparent 60%);
  border: 1px solid rgba(157, 255, 98, 0.42);
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.55),
    0 12px 40px rgba(0, 0, 0, 0.5),
    inset 0 0 34px rgba(120, 255, 80, 0.06);
  clip-path: polygon(0 0, calc(100% - 18px) 0, 100% 18px, 100% 100%, 18px 100%, 0 calc(100% - 18px));
}

.sm-ring {
  --pct: 100%;
  --ring-color: #9dff62;
  width: 96px;
  height: 96px;
  border-radius: 50%;
  background: conic-gradient(var(--ring-color) var(--pct), rgba(70, 92, 62, 0.32) 0);
  display: grid;
  place-items: center;
  position: relative;
  filter: drop-shadow(0 0 10px rgba(140, 255, 90, 0.45));
}
.sm-ring::after {
  content: "";
  position: absolute;
  inset: 5px;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 38%, #16211a, #0a100d 70%);
  box-shadow: inset 0 0 18px rgba(0, 0, 0, 0.8);
}
.sm-ring-inner {
  position: relative;
  z-index: 1;
  text-align: center;
  line-height: 1;
}
.sm-ring-value {
  font-size: 25px;
  font-weight: 700;
  letter-spacing: -0.5px;
  color: #efffe4;
}
.sm-ring-label {
  font-size: 7.5px;
  letter-spacing: 1.6px;
  color: #9dff62;
  margin-top: 4px;
}

.sm-main { min-width: 0; }
.sm-topline {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.sm-title {
  font-size: 9px;
  letter-spacing: 3.2px;
  color: #9dff62;
  font-weight: 700;
}
.sm-state {
  font-size: 8px;
  letter-spacing: 1.4px;
  padding: 2px 6px;
  border: 1px solid rgba(157, 255, 98, 0.35);
  color: #c8f7a6;
  white-space: nowrap;
}
.sm-numberline {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  margin: 1px 0 1px;
}
.sm-number {
  font-size: 49px;
  line-height: 0.92;
  font-weight: 800;
  color: #f2ffdf;
  text-shadow: 0 0 18px rgba(157, 255, 98, 0.5);
  font-variant-numeric: tabular-nums;
}
.sm-number.is-hot { color: #ffcf7a; text-shadow: 0 0 20px rgba(255, 170, 70, 0.65); }
.sm-number.is-critical { color: #ff9b6a; text-shadow: 0 0 22px rgba(255, 110, 60, 0.7); }
.sm-caption {
  font-size: 8.5px;
  letter-spacing: 1.7px;
  color: #a9c39a;
  padding-bottom: 6px;
  line-height: 1.35;
}
.sm-subline {
  display: flex;
  gap: 14px;
  font-size: 8.5px;
  letter-spacing: 1.3px;
  color: #b9c9ae;
  white-space: nowrap;
}
.sm-subline b { color: #f0ffdf; font-size: 11px; margin-left: 4px; font-variant-numeric: tabular-nums; }

.sm-side {
  border-left: 1px solid rgba(157, 255, 98, 0.2);
  padding-left: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.sm-spoils-label { font-size: 8px; letter-spacing: 2.4px; color: #9dff62; }
.sm-spoils {
  font-size: 30px;
  font-weight: 800;
  line-height: 1;
  color: #ffd98c;
  text-shadow: 0 0 16px rgba(255, 170, 60, 0.4);
  font-variant-numeric: tabular-nums;
}
.sm-combo {
  font-size: 8px;
  letter-spacing: 1.5px;
  color: #a9c39a;
  min-height: 11px;
}
.sm-combo.is-hot { color: #ffcf7a; }

.sm-threat {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 10px;
  align-items: center;
  border-top: 1px solid rgba(157, 255, 98, 0.16);
  padding-top: 7px;
  font-size: 8px;
  letter-spacing: 1.5px;
  color: #c3d3b7;
}
.sm-threat-name { color: #eef7e6; white-space: nowrap; }
.sm-track {
  height: 5px;
  background: rgba(60, 78, 54, 0.5);
  overflow: hidden;
}
.sm-track i {
  display: block;
  height: 100%;
  width: 100%;
  background: linear-gradient(90deg, #6fd14b, #d7ff9e);
  transition: width 200ms linear;
}
.sm-track i.low { background: linear-gradient(90deg, #c4552e, #ff9b5a); }
.sm-track i.mid { background: linear-gradient(90deg, #b48a2a, #ffd36a); }
.sm-threat-pct { color: #f5ffe8; font-size: 10px; }

.sm-freeze {
  position: absolute;
  left: 50%;
  top: calc(100% + 6px);
  transform: translateX(-50%) scale(0.92);
  padding: 5px 18px;
  font-size: 15px;
  letter-spacing: 5px;
  font-weight: 700;
  color: #eaffff;
  background: linear-gradient(90deg, rgba(30, 92, 106, 0), rgba(42, 128, 148, 0.85), rgba(30, 92, 106, 0));
  border-top: 1px solid rgba(190, 248, 255, 0.8);
  border-bottom: 1px solid rgba(190, 248, 255, 0.8);
  opacity: 0;
  transition: opacity 120ms ease, transform 120ms ease;
  white-space: nowrap;
}
.sm-freeze.is-on { opacity: 1; transform: translateX(-50%) scale(1); }

.sm-banner {
  position: absolute;
  left: 50%;
  top: calc(100% + 42px);
  transform: translateX(-50%);
  font-size: 13px;
  letter-spacing: 4px;
  font-weight: 700;
  color: #f6ffdf;
  text-shadow: 0 0 16px rgba(157, 255, 98, 0.7);
  opacity: 0;
  transition: opacity 180ms ease;
  white-space: nowrap;
}
.sm-banner.is-on { opacity: 1; }
.sm-banner.is-good { color: #ffe4a3; text-shadow: 0 0 16px rgba(255, 180, 70, 0.8); }
.sm-banner.is-rot { color: #c9ff9a; }

.sm-arrow {
  position: fixed;
  left: 0;
  top: 0;
  width: 46px;
  height: 46px;
  margin: -23px 0 0 -23px;
  display: grid;
  place-items: center;
  opacity: 0;
  transition: opacity 150ms ease;
  pointer-events: none;
  z-index: 7;
  color: #b9ff7e;
  filter: drop-shadow(0 0 8px rgba(140, 255, 90, 0.75));
}
.sm-arrow.is-on { opacity: 0.95; }
.sm-arrow svg { width: 30px; height: 30px; display: block; }
.sm-arrow .sm-arrow-dist {
  position: absolute;
  bottom: -9px;
  font-size: 8px;
  letter-spacing: 1px;
  color: #e8ffd6;
  text-shadow: 0 1px 3px #000;
  font-family: "Trebuchet MS", sans-serif;
  white-space: nowrap;
}
.sm-arrow.is-close { color: #ffb469; filter: drop-shadow(0 0 9px rgba(255, 150, 70, 0.85)); }

@media (max-width: 900px) {
  #sightmeter { width: 92vw; }
  .sm-panel { grid-template-columns: 92px 1fr 118px; }
  .sm-ring { width: 76px; height: 76px; }
  .sm-number { font-size: 38px; }
}
`;

const ARROW_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true">'
  + '<path d="M16 3 L28 24 L16 19 L4 24 Z" fill="currentColor" stroke="rgba(10,20,10,0.7)" stroke-width="1.2"/>'
  + '</svg>';

const THREAT_MAX = 3;

export class SightMeter {
  constructor(camera) {
    this.camera = camera;
    this.freezeTimer = 0;
    this.bannerTimer = 0;
    this.frozenTotal = 0;
    this.lastScore = -1;
    this.lastCombo = -1;
    this.cache = { share: -1, decaying: -1, crumbling: -1, watched: -1, pct: -1 };
    this._vectors = [new T.Vector3(), new T.Vector3(), new T.Vector3()];

    this.injectStyle();
    this.build();
  }

  injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = STYLE;
    document.head.appendChild(style);
  }

  build() {
    const hud = document.getElementById('hud') || document.body;
    const root = document.createElement('div');
    root.id = 'sightmeter';
    root.innerHTML = `
      <div class="sm-panel">
        <div class="sm-ring" id="sm-ring">
          <div class="sm-ring-inner">
            <div class="sm-ring-value" id="sm-ring-value">100%</div>
            <div class="sm-ring-label">SIGHT</div>
          </div>
        </div>
        <div class="sm-main">
          <div class="sm-topline">
            <span class="sm-title">UNSEEN STONE ROTTING</span>
            <span class="sm-state" id="sm-state">STABLE</span>
          </div>
          <div class="sm-numberline">
            <span class="sm-number" id="sm-number">0</span>
            <span class="sm-caption">BLOCKS<br>BEYOND<br>YOUR EYE</span>
          </div>
          <div class="sm-subline">
            <span>CRUMBLING<b id="sm-crumbling">0</b></span>
            <span>HELD<b id="sm-watched">0</b></span>
            <span>HEARTS<b id="sm-hearts">3</b></span>
          </div>
        </div>
        <div class="sm-side">
          <div class="sm-spoils-label">SPOILS</div>
          <div class="sm-spoils" id="sm-spoils">0000</div>
          <div class="sm-combo" id="sm-combo">CHAIN x1</div>
        </div>
        <div class="sm-threat">
          <span class="sm-threat-name" id="sm-threat-name">NO STRUCTURE AT RISK</span>
          <div class="sm-track"><i id="sm-threat-bar" style="width:100%"></i></div>
          <span class="sm-threat-pct" id="sm-threat-pct">100%</span>
        </div>
      </div>
      <div class="sm-freeze" id="sm-freeze">FROZEN</div>
      <div class="sm-banner" id="sm-banner"></div>
      <div class="sm-arrows" id="sm-arrows"></div>
    `;
    hud.appendChild(root);
    this.root = root;
    this.ring = root.querySelector('#sm-ring');
    this.ringValue = root.querySelector('#sm-ring-value');
    this.stateEl = root.querySelector('#sm-state');
    this.numberEl = root.querySelector('#sm-number');
    this.crumblingEl = root.querySelector('#sm-crumbling');
    this.watchedEl = root.querySelector('#sm-watched');
    this.heartsEl = root.querySelector('#sm-hearts');
    this.spoilsEl = root.querySelector('#sm-spoils');
    this.comboEl = root.querySelector('#sm-combo');
    this.threatName = root.querySelector('#sm-threat-name');
    this.threatBar = root.querySelector('#sm-threat-bar');
    this.threatPct = root.querySelector('#sm-threat-pct');
    this.freezeEl = root.querySelector('#sm-freeze');
    this.bannerEl = root.querySelector('#sm-banner');

    this.arrows = [];
    for (let i = 0; i < THREAT_MAX; i++) {
      const el = document.createElement('div');
      el.className = 'sm-arrow';
      el.innerHTML = `${ARROW_SVG}<span class="sm-arrow-dist"></span>`;
      document.body.appendChild(el);
      this.arrows.push({ el, dist: el.querySelector('.sm-arrow-dist'), last: '' });
    }
  }

  show(visible) {
    this.root.classList.toggle('is-live', visible);
    if (!visible) {
      for (const arrow of this.arrows) {
        arrow.el.classList.remove('is-on');
        arrow.last = '';
      }
    }
  }

  // The rot system calls this when a watched block's clock slams shut.
  pulseFreeze(count = 1) {
    this.freezeTimer = 1.15;
    this.frozenTotal += count;
    this.freezeEl.textContent = `FROZEN ×${this.frozenTotal}`;
    this.freezeEl.classList.add('is-on');
  }

  flash(text, seconds = 1.6, kind = 'good') {
    this.bannerEl.textContent = text;
    this.bannerEl.className = `sm-banner is-on ${kind === 'rot' ? 'is-rot' : 'is-good'}`;
    this.bannerTimer = seconds;
  }

  message(text, kind = 'good', seconds = 3) {
    this.flash(text, seconds, kind);
  }

  reset() {
    this.freezeTimer = 0;
    this.bannerTimer = 0;
    this.frozenTotal = 0;
    this.freezeEl.classList.remove('is-on');
    this.bannerEl.classList.remove('is-on');
    this.cache = { share: -1, decaying: -1, crumbling: -1, watched: -1, pct: -1 };
    for (const arrow of this.arrows) {
      arrow.el.classList.remove('is-on');
      arrow.last = '';
    }
  }

  update(state, dt = 0) {
    // A hidden meter owns no arrows: without this a shot or win screen keeps a
    // stale threat arrow floating over a screen that is not about the ruin.
    if (!this.root.classList.contains('is-live')) {
      for (const arrow of this.arrows) {
        arrow.el.classList.remove('is-on');
        arrow.last = '';
      }
      return;
    }
    const sight = state.sight || {};
    const decaying = sight.decaying || 0;
    const crumbling = sight.crumbling || 0;
    const watched = sight.watched || 0;
    const share = Math.round((sight.standing ?? 1) * 100);

    if (share !== this.cache.share) {
      this.cache.share = share;
      this.ringValue.textContent = `${share}%`;
      this.ring.style.setProperty('--pct', `${Math.max(0, Math.min(100, share))}%`);
      const color = share < 55 ? '#ff8a5c' : share < 80 ? '#ffd168' : '#9dff62';
      this.ring.style.setProperty('--ring-color', color);
    }
    if (decaying !== this.cache.decaying) {
      this.cache.decaying = decaying;
      this.numberEl.textContent = String(decaying);
      this.numberEl.className = `sm-number${crumbling > 0 ? ' is-critical' : decaying > 80 ? ' is-hot' : ''}`;
    }
    if (crumbling !== this.cache.crumbling) {
      this.cache.crumbling = crumbling;
      this.crumblingEl.textContent = String(crumbling);
    }
    if (watched !== this.cache.watched) {
      this.cache.watched = watched;
      this.watchedEl.textContent = String(watched);
    }
    if (state.hearts !== undefined) this.heartsEl.textContent = String(state.hearts);

    let label = 'STABLE';
    if (crumbling > 0) label = 'CRUMBLING — LOOK NOW';
    else if (decaying > 80) label = 'ROTTING FAST';
    else if (decaying > 0) label = 'STIRRING';
    if (this.stateEl.textContent !== label) this.stateEl.textContent = label;

    const score = state.score ?? 0;
    if (score !== this.lastScore) {
      this.lastScore = score;
      this.spoilsEl.textContent = String(score).padStart(4, '0');
    }
    const combo = state.combo ?? 1;
    if (combo !== this.lastCombo) {
      this.lastCombo = combo;
      this.comboEl.textContent = `CHAIN x${combo}`;
      this.comboEl.classList.toggle('is-hot', combo > 1);
    }

    const integrity = Math.round((sight.integrity ?? 1) * 100);
    if (decaying > 0 && sight.groupName) {
      const shortName = String(sight.groupName).replace('The ', '').toUpperCase();
      if (this.threatName.textContent !== shortName) this.threatName.textContent = shortName;
      if (integrity !== this.cache.pct) {
        this.cache.pct = integrity;
        this.threatBar.style.width = `${integrity}%`;
        this.threatBar.className = integrity < 60 ? 'low' : integrity < 85 ? 'mid' : '';
        this.threatPct.textContent = `${integrity}%`;
      }
    } else if (this.threatName.textContent !== 'NO STRUCTURE AT RISK') {
      this.threatName.textContent = 'NO STRUCTURE AT RISK';
      this.threatBar.style.width = '100%';
      this.threatBar.className = '';
      this.threatPct.textContent = '100%';
      this.cache.pct = 100;
    }

    if (this.freezeTimer > 0) {
      this.freezeTimer -= dt;
      if (this.freezeTimer <= 0) this.freezeEl.classList.remove('is-on');
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerEl.classList.remove('is-on');
    }

    this.updateArrows(sight);
  }

  // Point each arrow at one of the nearest unseen rots. A threat that is already
  // inside the frame gets no arrow; one that is behind the keeper is pinned to
  // the left or right edge, so the instruction is always "turn".
  updateArrows(sight) {
    const threats = (sight.threats && sight.threats.length)
      ? sight.threats
      : (sight.threat ? [sight.threat] : []);
    const camera = this.camera;
    camera.updateMatrixWorld();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const radiusX = width * 0.5 - 74;
    const radiusY = height * 0.5 - 108;
    const cx = width * 0.5;
    const cy = height * 0.5;

    for (let i = 0; i < this.arrows.length; i++) {
      const arrow = this.arrows[i];
      const threat = threats[i];
      if (!threat) {
        if (arrow.last !== '') {
          arrow.el.classList.remove('is-on');
          arrow.last = '';
        }
        continue;
      }
      const world = this._vectors[i].set(threat.x, threat.y, threat.z);
      const camSpace = world.clone().applyMatrix4(camera.matrixWorldInverse);
      let dx;
      let dy;
      let onScreen = false;
      if (camSpace.z > -0.15) {
        // Behind the camera: shove it to the side it is actually on.
        dx = camSpace.x >= 0 ? 1 : -1;
        dy = camSpace.y > 1 ? 0.22 : -0.08;
      } else {
        const ndc = world.clone().project(camera);
        if (Math.abs(ndc.x) < 0.82 && Math.abs(ndc.y) < 0.74) {
          onScreen = true;
        }
        dx = ndc.x;
        dy = -ndc.y;
      }

      if (onScreen) {
        if (arrow.last !== 'screen') {
          arrow.el.classList.remove('is-on');
          arrow.last = 'screen';
        }
        continue;
      }

      const length = Math.hypot(dx, dy) || 1;
      dx /= length;
      dy /= length;
      const x = cx + dx * radiusX;
      const y = cy + dy * radiusY;
      const angle = Math.atan2(dx, -dy) * (180 / Math.PI);
      const key = `${Math.round(x)}|${Math.round(y)}|${Math.round(angle)}`;
      if (arrow.last !== key) {
        arrow.last = key;
        arrow.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) rotate(${angle}deg)`;
        arrow.el.style.left = '0px';
        arrow.el.style.top = '0px';
      }
      arrow.el.classList.add('is-on');
      arrow.el.classList.toggle('is-close', (threat.distance ?? 99) < 9);
      const distance = `${Math.max(1, Math.round(threat.distance ?? 0))}M`;
      if (arrow.dist.textContent !== distance) arrow.dist.textContent = distance;
    }
  }
}

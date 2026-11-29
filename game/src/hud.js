// The HUD is plain DOM over the canvas: crisp in a screenshot, readable at a
// glance, and never in the way. Three readings, all of them the twist:
//   left  — relics recovered, vigil left, and how much standing stone is in sight
//   right — the old corner SIGHT card, kept for the pause and win screens and
//           hidden at play by sightmeter.js, which owns the big central meter
//   floor — the named structure's integrity bar and the alarm line.
//
// The small card's count and arrow are still updated every frame so the two
// readings can never disagree, even though only one of them is visible.
//
// Counts come from config rather than the markup, so raising the relic count or
// the vigil cannot leave the HUD promising a number the run never reaches.

import { RELICS_TO_WIN, PLAYER } from './config.js';

const HEART_SVG = '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21S1.5 14.2 1.5 7.3C1.5 3.6 4.3 1 7.6 1c2 0 3.6 1 4.4 2.5C12.8 2 14.4 1 16.4 1c3.3 0 6.1 2.6 6.1 6.3C22.5 14.2 12 21 12 21z" fill="#e6b98a" stroke="#fff0cf" stroke-width="0.8"/></svg>';

export class Hud {
  constructor() {
    this.root = document.getElementById('hud');
    this.relicCount = document.getElementById('relic-count');
    this.pips = document.getElementById('relic-pips');
    this.heartsEl = document.getElementById('hearts');
    this.shareEl = document.getElementById('sight-share');
    this.shareBar = document.getElementById('share-bar');
    this.sightCount = document.getElementById('sight-count');
    this.sightState = document.getElementById('sight-state');
    this.sightPanel = document.getElementById('sight');
    this.arrow = document.getElementById('sight-arrow');
    this.threatName = document.getElementById('threat-name');
    this.threatPct = document.getElementById('threat-pct');
    this.threatBar = document.getElementById('threat-bar');
    this.warning = document.getElementById('warning');
    this.toastEl = document.getElementById('toast');
    this.flashEl = document.getElementById('flash');
    this.pauseEl = document.getElementById('pause');
    this.title = document.getElementById('title');
    this.win = document.getElementById('win');
    this.lose = document.getElementById('lose');
    this.winStats = document.getElementById('win-stats');
    this.loseStats = document.getElementById('lose-stats');
    this.loseReason = document.getElementById('lose-reason');
    this.toastTimer = 0;
    this.flashTimer = 0;
    this._playerX = 0;
    this._playerZ = 0;

    for (let i = 0; i < RELICS_TO_WIN; i++) {
      const pip = document.createElement('span');
      pip.className = 'pip';
      this.pips.appendChild(pip);
    }
    for (let i = 0; i < PLAYER.hearts; i++) {
      const heart = document.createElement('span');
      heart.className = 'heart';
      heart.innerHTML = HEART_SVG;
      this.heartsEl.appendChild(heart);
    }
    // The toast is the one line a player must not miss, so it is announced.
    this.toastEl.setAttribute('role', 'status');
    this.toastEl.setAttribute('aria-live', 'polite');
  }

  showScreen(name) {
    this.title.classList.toggle('is-hidden', name !== 'title');
    this.win.classList.toggle('is-hidden', name !== 'win');
    this.lose.classList.toggle('is-hidden', name !== 'lose');
    this.root.classList.toggle('is-hidden', name !== 'play');
    if (name !== 'play') this.setPaused(false);
    this.clearToast();
    this.warning.classList.remove('show');
  }

  setPaused(paused) {
    this.pauseEl.classList.toggle('is-hidden', !paused);
  }

  update(state) {
    const relics = state.relics;
    this.relicCount.textContent = String(relics).padStart(2, '0');
    const pips = this.pips.children;
    for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('on', i < relics);

    const hearts = this.heartsEl.children;
    for (let i = 0; i < hearts.length; i++) hearts[i].classList.toggle('empty', i >= state.hearts);

    const sight = state.sight;
    // How much of the stone near the keeper is still standing — the ruin's health.
    const share = Math.round((sight.standing ?? 1) * 100);
    this.shareEl.textContent = `${share}%`;
    this.shareBar.style.width = `${share}%`;
    this.shareBar.className = share < 55 ? 'low' : share < 80 ? 'mid' : '';

    this.sightCount.textContent = String(sight.decaying);
    this.arrow.style.opacity = sight.threat ? '1' : '0.16';
    if (sight.threat) {
      const angle = this._threatAngle(sight.threat, state.yaw);
      this.arrow.style.transform = `rotate(${angle}rad)`;
    }

    let label = 'STABLE';
    let cls = '';
    if (sight.crumbling > 0) {
      label = 'CRUMBLING';
      cls = 'critical';
    } else if (sight.decaying > 110 || (sight.standing ?? 1) < 0.85) {
      label = 'ROTTING';
      cls = 'alarm';
    } else if (sight.decaying > 0) {
      label = 'STIRRING';
      cls = 'alarm';
    }
    const shortName = sight.groupName ? sight.groupName.replace('The ', '').toUpperCase() : '';
    const distance = sight.threat ? ` · ${Math.max(1, Math.round(sight.threat.distance))}M` : '';
    this.sightState.textContent = sight.groupId && sight.decaying > 0
      ? `${label}${distance}`
      : label;
    this.sightPanel.classList.toggle('alarm', cls === 'alarm');
    this.sightPanel.classList.toggle('critical', cls === 'critical');

    if (sight.groupName && sight.decaying > 0) {
      this.threatName.textContent = shortName;
      const pct = Math.round((sight.integrity ?? 1) * 100);
      this.threatPct.textContent = `${pct}%`;
      this.threatBar.style.width = `${pct}%`;
      this.threatBar.className = pct < 60 ? 'low' : pct < 85 ? 'mid' : '';
    } else {
      this.threatName.textContent = 'NO STRUCTURE AT RISK';
      this.threatPct.textContent = '100%';
      this.threatBar.style.width = '100%';
      this.threatBar.className = '';
    }

    if (state.warning) {
      this.warning.textContent = state.warning;
      this.warning.classList.add('show');
      this.warning.classList.toggle('critical', cls === 'critical');
    } else {
      this.warning.classList.remove('show');
    }
  }

  // Bearing of the nearest unseen rot, relative to where the keeper looks:
  // 0 is dead ahead, +pi/2 hard right.
  _threatAngle(threat, yaw) {
    const dx = threat.x - this._playerX;
    const dz = threat.z - this._playerZ;
    const length = Math.hypot(dx, dz) || 1;
    const nx = dx / length;
    const nz = dz / length;
    const forward = nx * -Math.sin(yaw) + nz * -Math.cos(yaw);
    const right = nx * Math.cos(yaw) + nz * -Math.sin(yaw);
    return Math.atan2(right, forward);
  }

  setPlayer(x, z) {
    this._playerX = x;
    this._playerZ = z;
  }

  toast(text, kind = 'good', seconds = 2.6) {
    this.toastEl.textContent = text;
    this.toastEl.className = `toast show ${kind}`;
    this.toastTimer = seconds;
  }

  clearToast() {
    this.toastEl.className = 'toast';
    this.toastTimer = 0;
  }

  flash(kind = 'hit') {
    this.flashEl.className = kind;
    this.flashTimer = 0.32;
  }

  tick(dt) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('show');
    }
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) this.flashEl.className = '';
    }
  }

  showWin(seconds, relics, hearts, sight) {
    const watched = sight && sight.watched ? sight.watched : 0;
    this.winStats.innerHTML = `<div>TIME<b>${this._format(seconds)}</b></div>`
      + `<div>RELICS<b>${relics}/${RELICS_TO_WIN}</b></div>`
      + `<div>VIGIL<b>${hearts}/${PLAYER.hearts}</b></div>`
      + `<div>STONE IN SIGHT<b>${watched}</b></div>`;
    this.showScreen('win');
  }

  showLose(seconds, relics, reason) {
    this.loseReason.textContent = reason;
    this.loseStats.innerHTML = `<div>TIME<b>${this._format(seconds)}</b></div>`
      + `<div>RELICS<b>${relics}/${RELICS_TO_WIN}</b></div>`;
    this.showScreen('lose');
  }

  _format(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
}

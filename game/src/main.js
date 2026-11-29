// Entry point: read ?seed= and ?shot=, build the game, and stage a scene if asked.
// Everything below is static files: no network request, no build step, no worker.
//
// A page-error trace is kept on window.__consoleErrors so a headless play-test can
// assert a clean run without opening devtools, and window.__shotReady is only
// raised once a frame has really been drawn.

import { Game } from './game.js';
import { applyShotScene } from './shots.js';

window.__consoleErrors = [];
// Console errors count too, not just thrown page errors: three.js warns through
// console.error in some WebGL paths, and a headless play-test should see those.
const nativeError = console.error.bind(console);
console.error = (...args) => {
  window.__consoleErrors.push(args.map((arg) => String(arg)).join(' '));
  nativeError(...args);
};
window.addEventListener('error', (event) => {
  window.__consoleErrors.push(String(event.message || event.error || 'error'));
});
window.addEventListener('unhandledrejection', (event) => {
  window.__consoleErrors.push(`unhandled rejection: ${String(event.reason)}`);
});

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') ?? '1', 10) || 1;
const canvas = document.getElementById('scene');

function markReady() {
  if (window.__shotReady) return;
  window.__shotReady = true;
  document.documentElement.classList.add('shot-ready');
}

try {
  const game = new Game(canvas, seed);
  window.__sightrot = game;

  const shot = params.get('shot');
  if (shot) {
    applyShotScene(game, shot);
  } else {
    // Ready after the first frame has actually been drawn, not merely queued.
    requestAnimationFrame(() => requestAnimationFrame(markReady));
  }
} catch (error) {
  window.__consoleErrors.push(String(error && error.stack || error));
  const lede = document.querySelector('#title .lede');
  if (lede) lede.textContent = 'This browser could not start the ruin (WebGL unavailable).';
  markReady();
}

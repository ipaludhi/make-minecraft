// SIGHTROT — hand-in program for the make-minecraft-01 bounty.
//
// What it does, in order:
//   1. find the game beside this file (game/index.html must exist, or we stop);
//   2. clear any previous copy under the output directory, so a file deleted
//      from the source cannot linger in the published entry;
//   3. copy game/ and screenshots/ across, refusing a shot the scorer would
//      refuse (more than four, or one over 256 KiB);
//   4. write dossier.json with make.fun's own library, under the scorer's caps.
//
// The game itself is static: game/index.html plus ES modules and one vendored
// three.js build. No build step, no network request, nothing to start. Serve
// game/ with `node serve.ts` to play it at http://localhost:8080.
//
// Outside the grader /output does not exist, so MAKEFUN_OUTPUT_DIR stands in:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The scorer's own limits (reference/gate.json). text_max_bytes shapes the text
// it is given; the rest refuse an entry the scorer would refuse anyway: more than
// four screenshots or one over 256 KiB, more than 993 entries or 48 MiB of game
// files, or a path under game/ longer than 1000 bytes.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const GAME = join(HERE, 'game');
const SHOTS = join(HERE, 'screenshots');

// A missing cover or an oversized frame is a refused entry, so this is a stop,
// not a warning: the build should fail here rather than at the scorer.
function checkScreenshots() {
  if (!existsSync(SHOTS)) return;
  const files = readdirSync(SHOTS).filter((name) => /\.(jpe?g|png|webp)$/i.test(name));
  if (files.length === 0) throw new Error('SIGHTROT: screenshots/ holds no image');
  if (files.length > CAPS.screenshots.max) {
    throw new Error(`SIGHTROT: ${files.length} screenshots, at most ${CAPS.screenshots.max} allowed`);
  }
  for (const name of files) {
    const bytes = statSync(join(SHOTS, name)).size;
    if (bytes > CAPS.screenshots.max_bytes) {
      throw new Error(`SIGHTROT: ${name} is ${bytes} bytes, over ${CAPS.screenshots.max_bytes}`);
    }
  }
}

function handIn() {
  if (!existsSync(join(GAME, 'index.html'))) {
    throw new Error(`SIGHTROT: no game/index.html beside ${fileURLToPath(import.meta.url)}`);
  }
  checkScreenshots();

  mkdirSync(OUT, { recursive: true });
  for (const name of ['game', 'screenshots']) {
    rmSync(join(OUT, name), { recursive: true, force: true });
  }

  cpSync(GAME, join(OUT, 'game'), { recursive: true });
  mkdirSync(join(OUT, 'screenshots'), { recursive: true });
  if (existsSync(SHOTS)) cpSync(SHOTS, join(OUT, 'screenshots'), { recursive: true });

  const dossier = buildDossier(OUT, CAPS);
  // A dossier the scorer truncates is a dossier it reads half of: fail here, not there.
  const dossierText = typeof dossier === 'string' ? dossier : Buffer.from(dossier).toString('utf8');
  const textBytes = Buffer.byteLength(JSON.parse(dossierText).text ?? '');
  if (textBytes > CAPS.text_max_bytes) {
    throw new Error(`SIGHTROT: dossier text is ${textBytes} bytes, over ${CAPS.text_max_bytes}`);
  }
  writeFileSync(join(OUT, 'dossier.json'), dossier);
  return { dossier, textBytes };
}

const { dossier, textBytes } = handIn();
console.log(`SIGHTROT handed in at ${OUT}: dossier.json is ${Buffer.byteLength(dossier)} bytes`);
console.log(`SIGHTROT dossier text: ${textBytes} bytes, ${CAPS.text_max_bytes - textBytes} under the cap`);

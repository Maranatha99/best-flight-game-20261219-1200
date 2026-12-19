// TIRTA entrypoint for make.fun (Node 22, standard library only).
// The playable game lives in game/ as plain static files. This program
// stages game/ and screenshots/ into the output directory and asks the
// vendored make.fun library to describe them as dossier.json, which is
// what the judge reads alongside the screenshots.
//
// Try it locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const destination = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Stage the two payload trees the dossier describes.
mkdirSync(destination, { recursive: true });
cpSync(join(root, 'game'), join(destination, 'game'), { recursive: true });
const shotsSource = join(root, 'screenshots');
if (existsSync(shotsSource)) {
  cpSync(shotsSource, join(destination, 'screenshots'), { recursive: true });
}

// Caps mirror the scorer: bounded dossier text, four screenshots of at
// most 256 KiB each, and a generous ceiling on the game tree itself.
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(destination, limits);
  writeFileSync(join(destination, 'dossier.json'), dossier);
  console.log(`dossier.json written to ${join(destination, 'dossier.json')}`);
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`main.ts: dossier refused: ${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}

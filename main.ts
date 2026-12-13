// Gridfall Tactics — entry point for the make.fun turn-based tactics bounty.
//
// The game itself is the static site in game/ (plain ES modules on a
// canvas, no build step, no network, no sound): three stages of grid
// tactics where geometric tokens move on blue tiles, strike inside red
// range rings, and every combat forecast — damage and counterattack —
// is exact. This program is only the courier: it copies game/ and
// screenshots/ next to itself into the output directory
// (MAKEFUN_OUTPUT_DIR, or /output in the grader) and writes
// dossier.json with the vendored make.fun library so the judge can
// read the entry.
//
// Local check:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally:
//   node serve.ts   then open the printed address

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps, mirrored so a local run refuses exactly what the
// grader would: dossier text budget, at most 4 screenshots of 256 KiB,
// and the game tree limits (993 entries / 48 MiB / 1000-byte paths).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const gameFiles = readdirSync(join(out, 'game'), { recursive: true }).length;
  const shotFiles = readdirSync(join(out, 'screenshots')).filter((f) => !f.startsWith('.'));
  console.log(`Gridfall Tactics: ${gameFiles} game entries, ${shotFiles.length} screenshots (${shotFiles.sort().join(', ')})`);
  console.log(`Gridfall Tactics: game/, screenshots/ and dossier.json written to ${out}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`Gridfall Tactics: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

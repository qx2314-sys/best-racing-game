// Ghostline GP's hand-in program (Node 22, standard library only): the game is this
// directory's game/ folder — plain static files a desktop browser loads offline
// (game/index.html and its ES modules, no library, no network request) — and the program
// hands it in. It copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: game/ holds at most 993 files and directories and 48 MiB, its
// index.html at most 1 MiB; screenshots/ holds at most 4 images of 256 KiB each; the whole
// of /output shares the platform's cap of 1,000 entries and 64 MiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Every plain file and directory under a root, with sizes, for the pre-flight audit. */
function walk(root: string, rel = ''): { path: string; bytes: number; dir: boolean }[] {
  const found: { path: string; bytes: number; dir: boolean }[] = [];
  for (const entry of readdirSync(rel === '' ? root : join(root, rel), { withFileTypes: true })) {
    const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
    const st = lstatSync(join(root, path));
    if (entry.isDirectory()) {
      found.push({ path, bytes: 0, dir: true });
      found.push(...walk(root, path));
    } else if (entry.isFile()) {
      found.push({ path, bytes: st.size, dir: false });
    } else {
      found.push({ path, bytes: -1, dir: false });
    }
  }
  return found;
}

/** The audit buildDossier would fail on, in plain words, before it is attempted. */
function audit(dir: string): string[] {
  const problems: string[] = [];
  const game = walk(join(dir, 'game'));
  const files = game.filter((f) => !f.dir);
  if (game.length > caps.game_max_files) {
    problems.push(`game/ has ${game.length} files and directories (max ${caps.game_max_files})`);
  }
  const totalBytes = files.reduce((sum, f) => sum + Math.max(0, f.bytes), 0);
  if (totalBytes > caps.game_max_bytes) {
    problems.push(`game/ is ${totalBytes} bytes (max ${caps.game_max_bytes})`);
  }
  for (const f of game) {
    if (f.bytes === -1) problems.push(`game/${f.path} is a link or special file, not a plain file`);
    if (Buffer.byteLength(f.path) > GAME_PATH_MAX_BYTES) {
      problems.push(`game/${f.path} is a path of ${Buffer.byteLength(f.path)} bytes (max ${GAME_PATH_MAX_BYTES})`);
    }
  }
  const index = files.find((f) => f.path === 'index.html');
  if (!index) problems.push('game/index.html is missing');
  else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`game/index.html is ${index.bytes} bytes (max ${INDEX_HTML_MAX_BYTES})`);
  }
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('screenshots/ holds no image');
    if (shots.length > DOSSIER_MAX_IMAGES) {
      problems.push(`screenshots/ has ${shots.length} images (max ${DOSSIER_MAX_IMAGES})`);
    }
    for (const name of shots) {
      const bytes = lstatSync(join(shotsDir, name)).size;
      if (bytes > DOSSIER_MAX_BYTES) problems.push(`screenshots/${name} is ${bytes} bytes (max ${DOSSIER_MAX_BYTES})`);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`screenshots/${name} has a name the gate refuses`);
      }
    }
  }
  return problems;
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const problems = audit(out);
if (problems.length > 0) {
  console.error(`main.ts: the entry fails its own pre-flight audit (${problems.length}):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exitCode = 1;
} else {
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    console.log('main.ts: wrote /output (game/, screenshots/, dossier.json)');
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}

// Emberline GP — main.ts
// The entrypoint (Node 22, standard library only). It hands the game
// in: copy this directory's game/ and screenshots/ to /output and
// write /output/dossier.json with the kit's buildDossier library, so
// the gate can check the game and the judge can read it.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Run it twice and diff the two outputs: both runs must write the
// same bytes.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, as the kit documents them: the dossier text
// is capped at 160 KiB, at most 4 screenshots of 256 KiB each, game/
// at most 993 files and directories and 48 MiB in all.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`Emberline GP handed in: ${out}/dossier.json written.`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written:\n${refusalReport(out)}`);
  console.error(`(buildDossier stopped at the first it met: ${err.message})`);
  process.exitCode = 1;
}

// Every refusal buildDossier would make of the output directory, one
// line each, so a local run shows all of them at once instead of one
// at a time. It reads only directory listings and each screenshot's
// first 8 bytes.
function refusalReport(dir: string): string {
  const found: string[] = [];
  const fmt = (v: number): string => v.toLocaleString('en-US');

  const walk = (root: string): { files: { path: string; bytes: number }[]; entries: number } => {
    const files: { path: string; bytes: number }[] = [];
    let entries = 0;
    const stack: string[] = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const abs = rel === '' ? root : join(root, rel);
      for (const e of readdirSync(abs, { withFileTypes: true })) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        entries++;
        if (Buffer.byteLength(path) > 1000) found.push(`dossier cap: ${path} is over 1,000 bytes long`);
        const st = lstatSync(join(root, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) files.push({ path, bytes: st.size });
        else found.push(`dossier: ${path} is a symbolic link or special file (plain files and directories only)`);
      }
    }
    return { files, entries };
  };

  const game = walk(join(dir, 'game'));
  if (game.entries > 993) found.push(`dossier cap: game/ has ${fmt(game.entries)} files and directories (max 993)`);
  const gameBytes = game.files.reduce((sum, f) => sum + f.bytes, 0);
  if (gameBytes > 50331648) found.push(`dossier cap: game/ is ${fmt(gameBytes)} bytes (max 48 MiB)`);
  const index = game.files.find((f) => f.path === 'index.html');
  if (!index) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (index.bytes > 1048576) found.push(`dossier cap: game/index.html is ${fmt(index.bytes)} bytes (max 1 MiB)`);

  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing (it holds the game screenshots, the first by name the cover)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const path = join(shotsDir, name);
      const bytes = lstatSync(path).size;
      if (bytes > 262144) found.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max 256 KiB)`);
      const head = readFileSync(path).subarray(0, 8);
      if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }

  if (found.length === 0) return 'main.ts: no dossier.json written, but no refusal found by the local report.';
  return ['main.ts: no dossier.json written: buildDossier refuses this entry:', ...found.map((l) => `  ${l}`)].join('\n');
}

// Lanternfall — hand-in program for best-survival-game-01.
//
// Copies game/ and screenshots/ into the output directory, then builds the
// dossier with the kit's buildDossier and the competition's exact gate caps.
// Node 22, stdlib only. Runs twice and must write byte-identical output.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function main(): void {
  const root = dirname(fileURLToPath(import.meta.url));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || join(root, 'out');

  // /output itself is a grader-owned mount point (not removable by the
  // program user); clear only the entries inside it, never the directory.
  mkdirSync(outDir, { recursive: true });
  for (const entry of readdirSync(outDir)) {
    rmSync(join(outDir, entry), { recursive: true, force: true });
  }

  const gameDir = join(root, 'game');
  const shotsDir = join(root, 'screenshots');
  if (!existsSync(gameDir)) {
    throw new Error('game/ is missing from the entry root');
  }
  cpSync(gameDir, join(outDir, 'game'), { recursive: true });
  if (existsSync(shotsDir)) {
    cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });
  }

  try {
    const dossier = buildDossier(outDir, CAPS);
    writeFileSync(join(outDir, 'dossier.json'), dossier);
    console.log(`dossier.json: ${dossier.length} bytes`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error('REFUSAL: dossier build refused');
      console.error(`  reason: ${err.message}`);
      console.error(`  limit: ${err.limit ?? 'input'}`);
      process.exit(1);
    }
    throw err;
  }

  console.log(`Lanternfall dossier written to ${outDir}`);
}

main();

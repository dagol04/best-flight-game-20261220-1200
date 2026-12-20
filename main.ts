// Kestrel Ridge hand-in program (Node 22, standard library only).
// Copies the static game under game/ and the screenshots under
// screenshots/ into the output directory (/output in the grader, or
// MAKEFUN_OUTPUT_DIR locally) and writes dossier.json there with the
// vendored make.fun library, exactly as the bounty requires. The copy
// is a plain recursive file copy with sorted traversal, so two runs
// over the same repository write identical bytes.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(output, { recursive: true });
cpSync(join(root, "game"), join(output, "game"), { recursive: true });
mkdirSync(join(output, "screenshots"), { recursive: true });
if (existsSync(join(root, "screenshots"))) {
  cpSync(join(root, "screenshots"), join(output, "screenshots"), { recursive: true });
}

const dossier = buildDossier(output, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(output, "dossier.json"), dossier);
console.log(`Kestrel Ridge: wrote game/, screenshots/ and dossier.json (${dossier.length} bytes) to ${output}`);

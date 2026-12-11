// Level capacity analysis:  node tools/capacity.mjs [levelFile ...]   (default: every shipped level)
// Is peak demand below what the network can sustain under good play? See capacityProbe.mjs.
import { readFileSync } from "node:fs";
import { loadLevel } from "./botPlayers.mjs";
import { META } from "./levelMeta.mjs";
import { analyseLevel, formatReport } from "./capacityProbe.mjs";

const manifest = JSON.parse(readFileSync(new URL("../data/levels/manifest.json", import.meta.url), "utf8"));
const files = process.argv.slice(2).length ? process.argv.slice(2) : manifest.levels.map((l) => l.file ?? `${l.id}.json`);
for (const file of files) {
  const level = loadLevel(file);
  console.log(formatReport(analyseLevel(level, { meta: META[level.id] }), level) + "\n");
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { META } from "../tools/levelMeta.mjs";
import { analyseLevel, peakDemandPerMinute, LIMITS } from "../tools/capacityProbe.mjs";

// Design rule: a level is theoretically solvable indefinitely under good play.
// Peak demand stays below the network's measured sustainable capacity, and
// demand held at its peak can be survived by a plain fixed-time signal plan
// (bots are weaker than a good human, so this is conservative). Difficulty is
// the margin between the two, never a demand curve that outgrows the network.
const read = (p) => JSON.parse(readFileSync(new URL(`../data/levels/${p}`, import.meta.url), "utf8"));
const shipped = read("manifest.json").levels.map((l) => read(l.file));

for (const level of shipped) {
  test(`${level.id}: peak demand is sustainable under good play`, () => {
    const r = analyseLevel(level, { meta: META[level.id], quick: true });
    assert.ok(r.utilisation <= LIMITS.solvable, `peak ${r.peak.toFixed(1)}/min is ${(r.utilisation * 100).toFixed(0)}% of measured capacity ${r.capacity.perMinute.toFixed(1)}/min`);
    assert.ok(r.holders.length > 0, "a fixed-time plan survives demand held at its peak");
  });
}

test("difficulty comes from margin: the city levels run closer to capacity as entries are added", () => {
  const util = ["city_balanced", "city_rush", "city_crunch"].map((id) => {
    const level = shipped.find((l) => l.id === id);
    return peakDemandPerMinute(level);
  });
  assert.ok(util[0] < util[1] && util[1] < util[2], `peak demand rises on the same network: ${util.map((u) => u.toFixed(1))}`);
});

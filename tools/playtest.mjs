// Pacing / balance probe:  node tools/playtest.mjs [levelFile] [seeds]
// Plays a level with several bot strategies and prints how each run ended.
import { networkBalance } from "../scripts/traffic/util/networkBalance.js";
import { META } from "./levelMeta.mjs";
import { play, makeBot, withTow, withDivert, loadLevel, defaultPhases } from "./botPlayers.mjs";

const file = process.argv[2] ?? "first-junction.json";
const seeds = Number(process.argv[3] ?? 4);
const level = loadLevel(file);
const phases = process.env.PHASES ? JSON.parse(process.env.PHASES) : defaultPhases(level, META[level.id]);

const bots = {
  idle: () => makeBot("idle", phases),
  reckless: () => makeBot("reckless", phases),
  "fixed-8": () => makeBot("fixed", phases, { cycle: 8 }),
  "fixed-14": () => makeBot("fixed", phases, { cycle: 14 }),
  greedy: () => makeBot("greedy", phases),
  charger: () => makeBot("charger", phases),
  "charger+tow": () => withTow(makeBot("charger", phases)),
  "reckless+tow": () => withTow(makeBot("reckless", phases)),
  "charger+div": () => withDivert(makeBot("charger", phases)),
  "charger+tow+div": () => withDivert(withTow(makeBot("charger", phases))),
};
const mm = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const nb = networkBalance(level);
console.log(`${level.id}  ${nb.inputs} in / ${nb.outputs} out  demand ${nb.demand.toFixed(2)}/s vs discharge ${nb.capacity.toFixed(2)}/s = ${nb.pressure.toFixed(2)} (${nb.label}); worst exit ${nb.worstExit.id} x${nb.worstExit.ratio.toFixed(2)}`);
console.log(`${level.id}  goal ${level.goal ? mm(level.goal.surviveSeconds) : "-"}  (${seeds} seeds)`);
for (const [name, make] of Object.entries(bots)) {
  const rows = [];
  for (let seed = 1; seed <= seeds; seed++) rows.push(play(level, make(), { seed }));
  const avg = (k) => rows.reduce((a, r) => a + r[k], 0) / rows.length;
  const times = rows.map((r) => mm(r.time) + (r.status === "complete" ? "✓" : "")).join(" ");
  console.log(`${name.padEnd(16)} ends ${times.padEnd(28)} score ${avg("score").toFixed(0).padStart(5)}  cash ${avg("earned").toFixed(0).padStart(5)}  exits ${avg("throughput").toFixed(0).padStart(3)}  incidents ${avg("incidents").toFixed(1).padStart(4)}  diversions ${avg("diversionsUsed").toFixed(1).padStart(4)}  multiplier avg x${avg("avgMultiplier").toFixed(1)} peak x${avg("peakMultiplier").toFixed(1)}`);
}

// Sustainable-capacity probe: a LEVEL-DESIGN tool, never read by the simulation.
//
// "Can this level be survived indefinitely by good play?" is measured, not
// calculated: the real simulation is run headless with bots, so signals, yellow
// and clearance losses, merges, exit caps, geometry and the vehicle mix are all
// accounted for. Bots are weaker than a good human, so every number here is a
// conservative (lower-bound) estimate of what the network can do.
//
//   capacity    every entry flooded, gridlock and scheduled obstacles off: the best
//               exit rate any bot sustains (vehicles/min). Demand above this is
//               unavoidable failure.
//   utilisation peak demand / capacity. Difficulty is this margin: ~0.6 easy,
//               ~0.75 medium, ~0.85-0.9 hard, ~0.95 extreme.
//   peak hold   demand held at its peak with gridlock ON: does any bot survive?
//               This also checks entry queue room and the per-entry split, which
//               the flooded run cannot see.
//   incidents   capacity while each scheduled obstacle is in place, and how long
//               the backlog it builds takes to drain afterwards.
import { TrafficSession } from "../scripts/traffic/session/TrafficSession.js";
import { demandAt } from "../scripts/traffic/util/demand.js";
import { gameConfig, makeBot, defaultPhases } from "./botPlayers.mjs";

const TICK = 30;
export const LIMITS = { solvable: 0.95 }; // peak utilisation a shipped level may reach

const capacityBots = (phases) => ({
  "fixed-8": () => makeBot("fixed", phases, { cycle: 8 }),
  "fixed-14": () => makeBot("fixed", phases, { cycle: 14 }),
  "fixed-20": () => makeBot("fixed", phases, { cycle: 20 }),
  "fixed-25": () => makeBot("fixed", phases, { cycle: 25 }),
  greedy: () => makeBot("greedy", phases),
  charger: () => makeBot("charger", phases),
});

const gateRate = (level, g, t) => demandAt(level.demandCurves[g.demand.curve], t) * (g.demand.scale ?? 1);
const peakOf = (level, g) => Math.max(...level.demandCurves[g.demand.curve].map((p) => p.rate)) * (g.demand.scale ?? 1);

// Demand (vehicles/min) the level asks for at time t, and at its peak.
export const demandPerMinute = (level, t) => level.inputGates.reduce((a, g) => a + gateRate(level, g, t), 0) * 60;
export const peakDemandPerMinute = (level) => level.inputGates.reduce((a, g) => a + peakOf(level, g), 0) * 60;

function session(level, seed = 1) {
  return TrafficSession.create(level, structuredClone(gameConfig), { seed });
}

// A copy of the level with no goal, no scheduled obstacles and every entry pushing `rate(g)` per second.
function variant(level, rate, { gridlock = false, obstacles = [] } = {}) {
  const l = structuredClone(level);
  delete l.goal;
  l.obstacles = obstacles;
  if (!gridlock) l.gridlock = { fullSeconds: 1e9 };
  l.demandCurves = {};
  for (const g of l.inputGates) {
    const id = `probe_${g.id}`;
    l.demandCurves[id] = [{ time: 0, rate: rate(g) }];
    g.demand = { ...g.demand, curve: id, scale: 1 };
  }
  return l;
}

// Exit rate (vehicles/min) between `warmup` and `seconds` with every entry flooded, best of the bots.
export function probeCapacity(level, { meta, seconds = 480, warmup = 120, obstacles = [], bots = null } = {}) {
  const phases = defaultPhases(level, meta);
  const flooded = variant(level, () => 1.5, { obstacles });
  let best = { perMinute: 0, bot: null, perEntry: {} };
  for (const [bot, make] of Object.entries(capacityBots(phases))) {
    if (bots && !bots.includes(bot)) continue;
    const s = session(structuredClone(flooded));
    const play = make();
    let done = 0;
    const injected = {};
    const gates = s.diversions.gates;
    for (let i = 0; i < seconds * TICK; i++) {
      play(s);
      s.tick();
      if (i === warmup * TICK) {
        done = s.stats.completed;
        for (const g of gates) injected[g.levelId] = g.injected;
      }
    }
    const span = (seconds - warmup) / 60;
    const perMinute = (s.stats.completed - done) / span;
    if (perMinute > best.perMinute) best = { perMinute, bot, perEntry: Object.fromEntries(gates.map((g) => [g.levelId, (g.injected - injected[g.levelId]) / span])) };
    s.dispose();
  }
  return best;
}

// Demand held at its peak, gridlock on: which bots survive `seconds`?
export function probePeakHold(level, { meta, seconds = 600, seeds = [1, 2], bots = null } = {}) {
  const phases = defaultPhases(level, meta);
  const held = variant(level, (g) => peakOf(level, g), { gridlock: true });
  const out = {};
  for (const [bot, make] of Object.entries(capacityBots(phases))) {
    if (bots && !bots.includes(bot)) continue;
    const times = seeds.map((seed) => {
      const s = session(structuredClone(held), seed);
      const play = make();
      for (let i = 0; i < seconds * TICK && s.sim.status === "running"; i++) {
        play(s);
        s.tick();
      }
      const t = s.time;
      s.dispose();
      return t;
    });
    out[bot] = { survived: times.every((t) => t >= seconds - 1 / TICK), worst: Math.min(...times) };
  }
  return out;
}

// The whole report for one level. `quick` (the test suite) uses fewer bots and shorter runs.
export function analyseLevel(level, { meta, quick = false } = {}) {
  const opts = quick ? { seconds: 300, warmup: 90, bots: ["fixed-14", "fixed-20", "fixed-25"] } : {};
  const capacity = probeCapacity(level, { meta, ...opts });
  const peak = peakDemandPerMinute(level);
  const utilisation = peak / capacity.perMinute;
  const hold = probePeakHold(level, { meta, ...(quick ? { seconds: 360, seeds: [1], bots: ["fixed-14", "fixed-20"] } : {}) });
  const holders = Object.entries(hold).filter(([, r]) => r.survived).map(([b]) => b);
  const incidents = quick
    ? []
    : (level.obstacles ?? []).map((o) => {
        const reduced = probeCapacity(level, { meta, obstacles: [{ ...o, at: 0, duration: 1e9 }] }).perMinute;
        const demand = demandPerMinute(level, o.at);
        const after = demandPerMinute(level, o.at + o.duration);
        const backlog = (o.duration / 60) * Math.max(0, demand - reduced); // vehicles queued beyond what flows
        const spare = capacity.perMinute - after;
        return { id: o.id, at: o.at, duration: o.duration, reduced, demand, backlog, recoverySeconds: spare > 0 ? (backlog / spare) * 60 : Infinity };
      });
  const status = utilisation > 1 ? "OVER" : utilisation > LIMITS.solvable || holders.length === 0 ? "TIGHT" : "SOLVABLE";
  return { id: level.id, inputs: level.inputGates.length, outputs: level.outputGates.length, peak, capacity, utilisation, hold, holders, incidents, status };
}

export function formatReport(r, level) {
  const f = (x) => x.toFixed(1);
  const lines = [
    `LEVEL CAPACITY ANALYSIS  ${r.id}`,
    `  inputs / outputs     ${r.inputs} / ${r.outputs}`,
    `  peak demand          ${f(r.peak)} vehicles/min`,
    `  estimated capacity   ${f(r.capacity.perMinute)} vehicles/min (best bot: ${r.capacity.bot}; a good human can do a little better)`,
    `  utilisation          ${(r.utilisation * 100).toFixed(0)}%   margin ${f(r.capacity.perMinute - r.peak)} vehicles/min`,
    `  per entry            ${level.inputGates.map((g) => `${g.id} ${f(peakOf(level, g) * 60)} of ${f(r.capacity.perEntry[g.id] ?? 0)}`).join(", ")}  (peak demand of flooded share)`,
    `  peak held            ${r.holders.length ? `survived by ${r.holders.join(", ")}` : `no bot survives (best lasted ${Math.max(...Object.values(r.hold).map((h) => h.worst)).toFixed(0)}s)`}`,
  ];
  for (const i of r.incidents) {
    const rec = Number.isFinite(i.recoverySeconds) ? `drains in ~${i.recoverySeconds.toFixed(0)}s` : "NEVER drains (demand after it >= capacity)";
    lines.push(`  incident ${i.id.padEnd(12)} at ${i.at}s for ${i.duration}s: capacity ${f(i.reduced)}/min vs demand ${f(i.demand)}/min, backlog ~${i.backlog.toFixed(0)} cars, ${rec}`);
  }
  lines.push(`  status               ${r.status}`);
  if (r.status === "OVER") lines.push("  WARNING: peak demand exceeds estimated sustainable capacity. This level contains unavoidable failure.");
  else if (r.status === "TIGHT") lines.push(`  WARNING: above ${LIMITS.solvable * 100}% utilisation, or no bot survives the held peak: check by hand that good play can last.`);
  return lines.join("\n");
}

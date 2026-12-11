// Progression, goal, rating and demand tuning for the shipped levels, merged in
// by the generators so regenerating a level never drops its tuning. The level
// JSON stays the source of truth: these values end up in it.
const ramp = (pts) => ({ shift: pts.map(([time, rate]) => ({ time, rate })) });

// Per-gate authoring overrides, so a level's entry and exit capacity is explicit data:
//   inputs:  { gateId: { queueCapacity, demandScale } }   how much each entry can hold and how hard it pushes
//   outputs: { gateId: { outflowPerMinute } }             how fast each exit discharges (a downstream bottleneck)
// Tow pricing scales with each map's income: the first tow costs about 45 s of good-play income (costStep about half
// that) and start cash covers two. The road crew (roadworks last 2-3x longer than a crash) costs 1.5x a tow. Measured with tools/playtest.mjs (fixed-8 bot, cash / run time); retune from playtests.
export const META = {
  first_junction: {
    name: "Mill Town",
    progression: { order: 1, blurb: "Four entries, one exit, and left turns. Every car that gets through pays; queues cost you multiplier, and a queue that backs into the junction ends the shift.", teaches: ["signals", "queues", "congestion"] },
    demandCurves: ramp([[0, 0.064], [90, 0.086], [240, 0.112], [420, 0.133], [660, 0.155]]),
    curve: "shift",
    goal: { surviveSeconds: 720 },
        ratings: { bronze: { time: 360 }, silver: { time: 540, score: 4000 }, gold: { time: 720, score: 7000, maxIncidents: 3 } },
    gridlock: { fullSeconds: 6 },
    incidents: { duration: 14 },
    economy: { startCash: 150 },
    interventions: { tow: { cost: 70, costStep: 35 }, crew: { cost: 105, costStep: 35 } },
    // Roadworks close a link for a while (position 0.5 = midway between the junctions): the streams behind it stall, so the player must re-prioritise mid-shift
    obstacles: [
      { id: "roadworks_a", kind: "roadworks", position: 0.5, at: 150, duration: 30, blockedLanes: ["link_j_0_0_j_0_1"] },
      { id: "roadworks_b", kind: "roadworks", position: 0.5, at: 330, duration: 35, blockedLanes: ["link_j_1_0_j_1_1"] },
      { id: "roadworks_c", kind: "roadworks", position: 0.5, at: 520, duration: 40, blockedLanes: ["link_j_0_1_j_1_1"] },
    ],
    inputs: { input_w1: { queueCapacity: 14 }, input_n2: { queueCapacity: 8 }, input_w2: { queueCapacity: 12 }, input_e2: { queueCapacity: 8 } },
    // Playtest bots only (not written to the level): one phase per entry; the merges are at j_0_1 and j_1_1, E2 turns left into the exit
    botPhases: [["sg_j_0_1_ns_straight", "sg_j_1_1_ns_straight"], ["sg_j_0_0_ew_straight", "sg_j_0_1_ew_turn", "sg_j_1_1_ns_straight"], ["sg_j_1_0_ew_straight", "sg_j_1_1_ew_turn"], ["sg_j_1_1_e_left"]],
  },
  city_balanced: {
    name: "Harbour Street",
    progression: { order: 2, blurb: "Three entries, three exits. Balanced: every queue can be held, but not all at once.", teaches: ["priorities", "shared exits"], unlock: { after: "first_junction", medal: "bronze" } },
    demandCurves: ramp([[0, 0.058], [60, 0.091], [180, 0.125], [360, 0.158], [540, 0.183]]),
    curve: "shift",
    goal: { surviveSeconds: 720 },
        ratings: { bronze: { time: 360 }, silver: { time: 540, score: 5500 }, gold: { time: 720, score: 9500, maxIncidents: 2 } },
    gridlock: { fullSeconds: 9 },
    incidents: { duration: 15 },
    economy: { startCash: 210 },
    interventions: { tow: { cost: 105, costStep: 50 }, crew: { cost: 160, costStep: 50 } },
    inputs: { input_w1: { queueCapacity: 12 }, input_n1: { queueCapacity: 8 }, input_n3: { queueCapacity: 8 } },
    outputs: { output_s1: { outflowPerMinute: 18 }, output_s2: { outflowPerMinute: 18 }, output_s3: { outflowPerMinute: 18 } },
  },
  city_rush: {
    name: "Rush Hour",
    progression: { order: 3, blurb: "Four entries, still three exits. Demand runs close to what the exits can take.", teaches: ["triage", "downstream pressure"], unlock: { after: "city_balanced", medal: "bronze" } },
    demandCurves: ramp([[0, 0.055], [60, 0.087], [180, 0.119], [360, 0.15], [540, 0.174]]),
    curve: "shift",
    goal: { surviveSeconds: 720 },
        ratings: { bronze: { time: 360 }, silver: { time: 540, score: 5500 }, gold: { time: 720, score: 10000, maxIncidents: 3 } },
    gridlock: { fullSeconds: 9 },
    incidents: { duration: 15 },
    economy: { startCash: 220 },
    interventions: { tow: { cost: 110, costStep: 55 }, crew: { cost: 165, costStep: 55 } },
    inputs: { input_w1: { queueCapacity: 12 }, input_w2: { queueCapacity: 12 }, input_n1: { queueCapacity: 8 }, input_n3: { queueCapacity: 8 } },
    outputs: { output_s1: { outflowPerMinute: 18 }, output_s2: { outflowPerMinute: 18 }, output_s3: { outflowPerMinute: 18 } },
  },
  city_crunch: {
    name: "The Crunch",
    progression: { order: 4, blurb: "Five entries, three exits, run close to the limit. Something is always backing up: choose which queue waits.", teaches: ["pressure", "sacrifice"], unlock: { after: "city_rush", medal: "bronze" } },
    demandCurves: ramp([[0, 0.051], [60, 0.081], [180, 0.11], [360, 0.139], [540, 0.161]]),
    curve: "shift",
    goal: { surviveSeconds: 720 },
        ratings: { bronze: { time: 360 }, silver: { time: 540, score: 6000 }, gold: { time: 720, score: 11000, maxIncidents: 4 } },
    gridlock: { fullSeconds: 9 },
    incidents: { duration: 15 },
    economy: { startCash: 260 },
    interventions: { tow: { cost: 130, costStep: 65 }, crew: { cost: 195, costStep: 65 } },
    inputs: { input_w1: { queueCapacity: 12 }, input_w2: { queueCapacity: 12 }, input_n1: { queueCapacity: 8 }, input_n2: { queueCapacity: 8 }, input_n3: { queueCapacity: 8 } },
    outputs: { output_s1: { outflowPerMinute: 18 }, output_s2: { outflowPerMinute: 18 }, output_s3: { outflowPerMinute: 18 } },
  },
  network_01: {
    name: "Turning Traffic",
    progression: { order: 7, blurb: "Four arms, separate turn signals. Straight and turning cars share a crossing.", teaches: ["turns", "shared lanes"], unlock: { after: "network_02", medal: "bronze" } },
    demandCurves: ramp([[0, 0.088], [120, 0.176], [300, 0.294], [480, 0.44], [660, 0.586]]),
    curve: "shift",
    goal: { surviveSeconds: 720 },
        ratings: { bronze: { time: 360 }, silver: { time: 540, score: 13500 }, gold: { time: 720, score: 24000, maxIncidents: 3 } },
    gridlock: { fullSeconds: 8 },
    incidents: { duration: 16 },
    economy: { startCash: 520 },
    interventions: { tow: { cost: 260, costStep: 130 }, crew: { cost: 390, costStep: 130 } },
  },
  network_03: {
    name: "Connected Junctions",
    progression: { order: 5, blurb: "Two junctions share a road. A queue released too early lands on the next light.", teaches: ["propagation", "downstream blocking"], unlock: { after: "city_crunch", medal: "bronze" } },
    demandCurves: ramp([[0, 0.076], [90, 0.151], [240, 0.242], [420, 0.332], [600, 0.453]]),
    curve: "shift",
    goal: { surviveSeconds: 720 },
        ratings: { bronze: { time: 360 }, silver: { time: 540, score: 17000 }, gold: { time: 720, score: 30000, maxIncidents: 3 } },
    gridlock: { fullSeconds: 8 },
    incidents: { duration: 16 },
    economy: { startCash: 600 },
    interventions: { tow: { cost: 300, costStep: 150 }, crew: { cost: 450, costStep: 150 } },
  },
  network_02: {
    name: "City Grid",
    progression: { order: 6, blurb: "A 3x2 grid with many gates. Something is always going wrong somewhere else.", teaches: ["scanning", "triage"], unlock: { after: "network_03", medal: "bronze" } },
    demandCurves: ramp([[0, 0.112], [90, 0.186], [240, 0.26], [420, 0.335], [600, 0.409]]),
    curve: "shift",
    goal: { surviveSeconds: 900 },
        ratings: { bronze: { time: 360 }, silver: { time: 540, score: 34000 }, gold: { time: 900, score: 62000, maxIncidents: 4 } },
    gridlock: { fullSeconds: 8 },
    incidents: { duration: 16 },
    economy: { startCash: 1050 },
    interventions: { tow: { cost: 530, costStep: 260 }, crew: { cost: 800, costStep: 260 } },
  },
};

// Applies a level's META to a generated level object (and points every gate at its curve).
export function applyMeta(level) {
  const m = META[level.id];
  if (!m) return level;
  const { curve, name, inputs = {}, outputs = {}, botPhases, ...rest } = m;
  Object.assign(level, rest, { name });
  for (const g of level.inputGates) {
    const { demandScale, ...patch } = inputs[g.id] ?? {};
    Object.assign(g, patch);
    g.demand = { ...g.demand, curve, ...(demandScale ? { scale: demandScale } : {}) };
  }
  for (const g of level.outputGates) Object.assign(g, outputs[g.id] ?? {});
  return level;
}

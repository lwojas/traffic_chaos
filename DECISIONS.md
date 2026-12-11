# Design decisions

The reasoning behind the current design, so later changes do not undo it by accident. `TRAFFIC_GUIDE.md` says how things work and what the rules are; this file says why, what was measured and what is still open. Update it when a decision changes.

## 1. The player causes failure, so vehicles stay dumb

Vehicles do no conflict avoidance, reservations or choosing their own way round queues. A bad signal choice has to have consequences, or there is no game. The collision model is simple on purpose: two active vehicles in both sides of a conflict zone make an incident.

**Exception: player-set diversions** (decided with the project owner). The original ban on rerouting was meant to stop cars getting smart on their own, not to ban player tools. The line:

- The player sets the diversion; cars never choose it.
- Paths are chosen by road length only, never by congestion, so a detour can still jam. Ties go to the lower id, so runs are deterministic.
- It changes the network (closed movements), not the drivers. `VehicleSystem` is unchanged; it just follows `VehicleStateComponent.steps`.
- A diversion can still cause failure: longer routes, extra load on other junctions, new conflicts.

## 2. Diversions

- **Close a movement, not a lane.** A left turn shares the straight approach lane, so "close the lane" would block both. A diversion closes one stream (`groupId@laneId`, the same id as its world control).
- **Two slots, reusable, 20 s cooldown** (`diversions.slots` / `diversions.cooldown`; levels can override, `slots: 0` turns them off). It is free, so it is a real alternative to paying the road crew. More slots are the intended upgrade later.
- **Committed cars drive through.** A car already in the movement, or too close to stop comfortably, keeps its path. Nothing swerves at the last moment, which is what avoids several collisions at once. Cars further back, queued ones included, are rerouted at once.
- **Detours rejoin the car's own route if they can, else go to the nearest open exit** (any exit pays the same). The first version only rejoined, and on grids with no left turns almost every closure was refused.
- **A closure that leaves an entry with no way out is refused** ("no other way round").
- **Incident "Divert"** (incident panel): closes the movements into the road an incident blocks, as many as can close without trapping an entry, in one slot. It lifts itself, with no cooldown, when the incident clears. A crash in a junction box can block several arms, so it may only close some of them.
- **UI adds nothing on screen.** Press and hold a world control (about 0.45 s) or right-click to divert or reopen; a quick tap still toggles the light. A closed control wears a striped barrier; hover shows the closed movement and the detours; the tooltip shows slots and refusal reasons. No new buttons or modes.
- **Not measured:** what a diversion recovers. The capacity bots only run fixed signal phases and never green a detour's lights.

## 3. Every level is solvable under good play

The problem found: demand did not grow forever (every curve flattens at its last point), but on four maps even the flat peak was above what the network can carry. Mill Town's one exit lane tops out at about **56 vehicles/min** even on a permanent green, and the best bot managed 52/min against a peak demand of 86/min (166%). Failure there was certain whatever the player did.

The rule: **peak demand < sustainable network capacity.** Difficulty is the margin between them, not a demand curve that outgrows the network.

| Peak utilisation | Feel |
|---|---|
| ~60-70% | easy |
| ~75% | medium |
| ~85-90% | hard |
| ~93-95% | extreme |

- **Capacity is measured, not calculated.** `tools/capacity.mjs` runs the real simulation headless with every entry flooded and takes the best bot's exit rate. That already includes signals, yellow and clearance losses, merges, exit caps, geometry and the vehicle mix; deriving it from geometry would be complicated and still wrong. Bots are weaker than a good human, so the figure is a lower bound.
- **Throughput alone is not enough.** Each entry also has to hold the cars that arrive during one red phase. A level whose peak is under capacity can still be unwinnable if its entry queues are too small for a long cycle (Turning Traffic failed this at 88%). So the tool also runs demand held at its peak with gridlock on.
- **A test enforces it.** `tests/capacity.test.js` fails if a shipped level is above 95% utilisation, or if no fixed-time plan survives the held peak. An impossible level cannot ship silently.
- **Shipped targets:** Mill Town 70%, Harbour Street 75%, Rush Hour 85%, The Crunch 93%, Connected Junctions 80%, City Grid 85%, Turning Traffic 80%. These are bot-measured and not hand-playtested. Mill Town at 70% may feel gentle, and its roadworks barely bite (only the third builds a small backlog).
- **Incidents are emergencies, not death sentences.** With steady-state demand under capacity, a closure builds a backlog that drains once it ends. The tool reports each scheduled obstacle's reduced capacity, backlog and drain time.

## 4. No adaptive demand

Considered and rejected: "congestion high, so spawn fewer cars". It would make the worse you play, the less traffic you get, which removes consequences.

The finite input queues already do the job. A network that cannot take traffic backs up into the entry queue, a queue that stays full for `gridlock.fullSeconds` is failure, and because demand is under capacity the player always has a way back. Demand is a fixed curve per level, known to the author, the same on every attempt.

## 5. Smoother arrivals, still seeded

Arrival gaps are Erlang-distributed (`arrivals.shape`, default 4; 1 is the old Poisson behaviour). The average rate is the curve either way. At a steady 22/min to one entry, a minute's count used to range 14-29 (5th-95th percentile) and now ranges 18-25. A player should lose to decisions, not to an unlucky clump. Still deterministic: same level, seed and commands give the same result.

## 6. One reward system, congestion sets the multiplier

Unchanged. Exits pay, congestion (the worst stream's pressure) is the only input to the multiplier, a low multiplier is not failure, and only gridlock ends a level. Do not add a second multiplier, combo or hidden meter.

## 7. Left turns on the city maps

Mill Town had left turns (a per-arm left signal group at every junction); Harbour Street, Rush Hour and The Crunch did not, so the player found left-turn signals missing. They are now on (`lefts: true` on the city network in `tools/generate-grid-network.mjs`).

No entry route uses them yet: entries are on the west and north edges and every exit is on the south edge, so a single left from either never reaches an exit. So they matter for signal control and diversion detours, and capacity and difficulty did not change. To get left-turning traffic, add an east-edge entry (like Mill Town's E2) and re-check it with the capacity tool. Connected Junctions, City Grid and Turning Traffic still have no left turns.

## Open questions

- **Feel.** Nothing here is hand-playtested. Open: the hold-to-divert timing, whether 2 slots with a 20 s cooldown is too generous now that diversion is free, whether the barrier reads at a glance, and whether Mill Town at 70% is too gentle.
- **Per-lane entry queues.** Each entry has one queue for all its lanes, so a blocked front car holds up cars bound for a free lane.
- **Left-turn traffic on the city maps** (see 7), and left turns on the other three maps.
- **Diversion recovery** is unmeasured (see 2).

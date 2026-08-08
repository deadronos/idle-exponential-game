# Progenitor — Design Spec

**Date:** 2026-08-07
**Status:** Approved (concept 3: Von Neumann probe economy, simulation-leaning)

## 1. Concept

**Progenitor** is a browser idle/simulation game about self-replication. You are
the sole surviving von Neumann probe seed ("Progenitor"). You build copies of
yourself, send them out across a procedurally generated star system, consume
finite planetary mass, and eventually seed a new galaxy via the **Diaspora**
prestige layer.

The exponential idle math is diegetic: buying a probe *is* replication, and the
cost curve is "swarm complexity" — each copy is harder to coordinate than the
last. The simulation layer adds what the previous game lacked: **space, travel
time, fuel, and finite resources**. Planets are not infinite multipliers; they
get consumed, and you must expand.

## 2. Core loop

1. Build probes at the home Foundry (exponential cost, sequential build queue).
2. Assign probes to bodies to mine **Minerals**, harvest **Volatiles** (fuel),
   or collect **Data** (research).
3. Travel costs fuel and takes time proportional to orbital distance — the
   logistics decision is *where* to send the swarm.
4. Bodies are finite: fully consumed worlds go dark, forcing expansion.
5. Spend Minerals/Volatiles/Data on upgrades and a 3-branch mutation research
   tree.
6. Reach a lifetime-mass threshold, trigger **Diaspora**: reset the system,
   keep **Evolution Shards** (1.5x per shard) and pick 1 of 3 random permanent
   **Mutations**. Each run generates a new, harder system.

## 3. Simulation model

### Resources

| Resource   | Produced by            | Spent on                                  |
|------------|------------------------|-------------------------------------------|
| Minerals   | Mining rocky bodies    | Probe construction, upgrades, research    |
| Volatiles  | Harvesting ice/atmos   | Travel fuel, upgrades, research           |
| Data       | Derelicts / processors | Research, upgrades                        |

### Bodies

Each body is procedurally generated and has:

- type (`rocky`, `ice`, `gas`, `asteroid`, `derelict`, `exotic`)
- orbit radius + angle (determines travel distances and the map layout)
- finite reserves of each resource
- extraction-rate factors per resource
- a hazard level (0..1) that penalizes extraction until researched away
- one optional modifier affix (procedural variety: *Rich Veins*, *Ammonia Fog*,
  *Micrometeor Swarm*, ...)

Generation is **seeded and deterministic** from `systemSeed`; the save stores
the seed plus per-body *consumed* amounts, so the world regenerates identically
on load without persisting the whole catalogue.

### Probes and logistics

- Probes are fungible units. New probes spawn at the home Foundry.
- `send(body, task, n)` launches probes from the Foundry into a transit batch
  with `etaMs = distance / speed`. Travel consumes
  `fuel = distance * FUEL_PER_PX * n` (Volatiles) at launch.
- On arrival, probes join that body's working pool for the task.
- `recall(body, task, n)` and `reassign(from, to, task, n)` move probes between
  bodies (also costing fuel and travel time).
- Extraction per tick: `rate = working[n] * BASE_RATE[task] * bodyFactor *
  multipliers * hazardFactor`, capped by the body's remaining reserve.
- Building: sequential queue at the Foundry; each probe takes `buildTime`
  seconds, reduced by build-speed multipliers.

## 4. Progression

- **Upgrades** (5 one-shots): Probe Chassis, Ion Drive, Deep Veins, Fusion
  Cell, Assembly Line.
- **Research** (3 branches x 4 nodes):
  - *Metallurgy* — extraction multipliers (minerals/volatiles/data).
  - *Propulsion* — travel speed, fuel efficiency.
  - *Automation* — build speed, global extraction, and **Autonomous Routing**
    (unlocks the auto-assign button).
- **Diaspora prestige**: `shards = floor(log10(lifetimeMinerals))`, multiplier
  `1.5^shards`. After reset the player picks 1 of 3 sampled mutations from a
  fixed pool (e.g. +20% mineral extraction, -15% probe cost, +2 starting
  probes).
- **Random events** every 2-5 minutes: Solar Flare (travel -50%), Meteor
  Shower (mining +50%), Derelict Signal (data burst), Fuel Cache (volatile
  burst), Rogue AI (build +50%). Each lasts 60 s and is logged.

## 5. Offline progress

Same as before: capped at 24 h. On boot, extraction is extrapolated at current
rates, transit ETAs and the build queue advance, and a "welcome back" report is
shown. Offline math is approximate by design (no per-modifier simulation).

## 6. Architecture

- Same stack: React 18 + TypeScript + Vite + Zustand + Tailwind +
  framer-motion. **R3F/three are removed** — the map is an SVG orbital view,
  which is more readable for a logistics simulation.
- `decimal.js` retained for numbers above 1e15.
- Pure logic split: `rng.ts`, `generation.ts`, `formulas.ts`, `engine.ts`,
  `content.ts` — unit-tested with **vitest** (new).
- Zustand persist under `progenitor/save/v1`. Save version mismatch hard-resets
  (intentional, no migration toolchain for v0).

```
src/
  game/       types.ts, rng.ts, generation.ts, formulas.ts, engine.ts,
              content.ts, state.ts
  hooks/      useGameLoop.ts, useDerived.ts, useKeyboardShortcuts.ts
  components/ TopBar, SystemMap, BodyPanel, FleetPanel, ResearchPanel,
              UpgradesPanel, PrestigeModal, EventLog, StatsPanel, SaveLoad,
              NumberDisplay
  utils/      number.ts
  App.tsx, main.tsx, index.css
```

## 7. Save schema (v1)

Seed, diaspora count, resources, lifetime totals, probe count, build queue,
per-body consumed/discovered state, transit batches, upgrades, research,
mutations, shards, active modifiers, next event time, event log, stats,
timestamps.

## 8. UI layout

- Top bar: resources, probe count, shards, prestige button, panels.
- Main: SVG orbital map (star, orbit rings, bodies, animated probe dots).
- Click a body -> side panel: reserves, rates, working probes, send/recall/
  reassign controls, hazard warning.
- Panels: Research (tree), Upgrades, Fleet/Stats, Save, Event log.
- Hotkeys: `R` research, `U` upgrades, `E` stats, `S` save, `P` diaspora,
  `Esc` close, `Space` salvage sweep (click-to-earn, 5% of mineral rate).

## 9. Non-goals (v1)

- No per-probe cargo, pathfinding, or 3D rendering.
- No multiplayer, no backend, no saves migration tooling.
- No combat beyond hazard mitigation and event modifiers.

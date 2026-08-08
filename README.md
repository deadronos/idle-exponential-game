# Progenitor

A von Neumann **self-replication idle/simulation** game. You are the sole
surviving probe seed. Build copies of yourself, swarm across a procedurally
generated star system, consume finite worlds, and eventually seed a new galaxy
through the **Diaspora** prestige layer.

Built with React 18 + TypeScript + Vite + Zustand + Tailwind + framer-motion.
No game engine — the simulation is a small pure-logic layer unit-tested with
vitest.

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:5173 — your swarm boots in orbit around **Foundry-01**.

## Scripts

| Command            | What it does                              |
|--------------------|-------------------------------------------|
| `npm run dev`      | Vite dev server with HMR                  |
| `npm run build`    | Type-check + production build to `dist/`  |
| `npm run preview`  | Serve the built bundle locally            |
| `npm run typecheck`| TypeScript only                           |
| `npm test`         | Vitest unit tests for the game logic      |

## How to play

* **Fabricate probes** at the Foundry (`1`). Every copy costs more than the
  last — that cost curve *is* the self-replication math.
* **Send probes** to bodies to mine **Minerals**, harvest **Volatiles**
  (travel fuel), or decode **Data** (research). Travel takes time and burns
  fuel proportional to orbital distance.
* **Worlds are finite.** A body's reserves drain as you extract; depleted
  worlds go dark and you must expand outward.
* **Research** 3 branches (`R`): Metallurgy (extraction), Propulsion
  (speed/fuel), Automation (build speed + auto-routing). Buy one-shot
  Upgrades (`U`).
* Reach **100K lifetime minerals**, then trigger the **Diaspora** (`P`):
  convert lifetime mass into permanent **Evolution Shards** (1.5x per shard)
  and choose 1 of 3 random **Mutations** that persist forever.
* Watch for **random events** — solar flares, meteor showers, derelict
  signals — they buff or debuff the swarm for 60s.

## Architecture

```
src/
  game/
    types.ts      — JSON-serializable SaveShape + shared types
    rng.ts        — seeded PRNG (mulberry32)
    generation.ts — deterministic procedural star-system generation
    formulas.ts   — cost, travel, extraction, prestige math
    engine.ts     — tick: extraction, transit, build queue, events, offline
    content.ts    — upgrades, research tree, mutations, event catalogue
    state.ts      — Zustand store + localStorage persistence
  hooks/
    useGameLoop.ts        — offline catch-up + 100ms tick
    useDerived.ts         — rates, per-body summaries, prestige preview
    useKeyboardShortcuts.ts
  components/
    SystemMap.tsx         — SVG orbital map with animated probe transit
    BodyPanel.tsx         — per-body send / recall / reassign controls
    FoundryCard.tsx       — probe fabrication + queue
    FleetPanel.tsx        — global fleet overview
    ResearchPanel.tsx, UpgradesPanel.tsx
    PrestigeModal.tsx     — shards + mutation pick
    EventLog.tsx, StatsPanel.tsx, SaveLoad.tsx, TopBar.tsx
  utils/number.ts         — SI + scientific formatting (decimal.js > 1e15)
  App.tsx
```

## Simulation cheat sheet

| Concept            | Formula                                              |
|--------------------|------------------------------------------------------|
| Probe cost         | `10 * 1.15^owned * (1 - mutationDiscount)`            |
| Travel time        | `distance / (60px/s * speedMult)`                    |
| Travel fuel        | `distance * 0.05 * count * fuelMult`                 |
| Extraction        | `working * baseRate * bodyFactor * mult * hazardFactor` |
| Hazard factor      | `1 - hazard * (1 - resistance)`                      |
| Evolution shards   | `floor(log10(lifetimeMinerals))`                     |
| Shard multiplier   | `1.5^shards`                                          |

## Procedural generation

Every run generates a new star system from `(seed, run)`:

* 9 bodies with types (rocky, ice, gas, asteroid, exotic, derelict), names,
  orbit positions, finite reserves, and hazard levels
* 8 possible anomalies ("Rich Veins", "Ancient Wreckage", ...) that change
  extraction factors
* Star types bias resource availability
* Later runs scale reserves up to keep pace with shard multipliers

Generation is deterministic, so saves only store the seed plus per-body
consumed amounts.

## Save format

* Auto-saves to `localStorage` under `progenitor/save/v1` every 10 seconds.
* Manual **Export / Import** as JSON in the Save panel (`S`).
* Schema is versioned; mismatched versions trigger a hard reset (intentional —
  no migration toolchain for a v0 build).

## Hotkeys

| Key       | Action                          |
|-----------|---------------------------------|
| `1`       | Fabricate a probe               |
| `Space`   | Salvage sweep (click-to-earn)   |
| `R`       | Research panel                  |
| `U`       | Upgrades panel                  |
| `E`       | Fleet / stats panel             |
| `S`       | Save panel                      |
| `P`       | Diaspora (prestige)             |
| `Esc`     | Close any panel                 |

## Performance

* 100ms simulation tick; the SVG map re-renders per frame only for transit
  animation.
* The save is small (seed + per-body counters), so snapshotting state at 10Hz
  is negligible.

# Quantum Foundry

A 4X-inspired exponential idle game. Build a self-replicating quantum factory
that mines **Quanta**, researches tech, and colonizes new planets.

Built with React 18 + TypeScript + Vite + Zustand + React Three Fiber + Tailwind +
framer-motion. No external game engines — only the React ecosystem.

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:5173 — the factory boots on **Helios Prime**.

## Scripts

| Command            | What it does                              |
|--------------------|-------------------------------------------|
| `npm run dev`      | Vite dev server with HMR                  |
| `npm run build`    | Type-check + production build to `dist/`  |
| `npm run preview`  | Serve the built bundle locally            |
| `npm run typecheck`| TypeScript only                           |

## How to play

* **Click the planet** (or press `Space`) to mine Quanta manually.
* Buy **Miners, Reactors, Fabricators, Dyson Nodes** (1–4 or `x1/x10/x100/Max`).
* Spend Quanta on **Upgrades** (one-shots) and **Research** (3 branches, exponential).
* Reach **1e12 Quanta** to colonize **Vulcanar-7**; reach **1e15** to colonize **Resonant Crystallis**.
* Hit a wall? Run a **Singularity** (`P`) — convert lifetime Quanta into
  permanent **Singularity Shards** (`1.5x` per shard).

## Architecture

```
src/
  game/
    types.ts        — Plain JSON types (SaveShape, Resources, etc.)
    formulas.ts     — Cost, production, prestige math (all exponentials)
    engine.ts       — Offline catch-up + tick driver
    state.ts        — Zustand store, persist middleware
    buildings.ts    — Building catalogue (4)
    upgrades.ts     — One-shot upgrades (5)
    research.ts     — Research tree (Automation fully implemented)
    planets.ts      — Colonizable planets (3)
  components/
    TopBar.tsx
    BuildingCard.tsx, BuildingList.tsx
    UpgradesPanel.tsx
    ResearchTree.tsx
    PlanetView.tsx
    StatsPanel.tsx
    PrestigeModal.tsx
    SaveLoad.tsx
    ManualClickArea.tsx
    NumberDisplay.tsx
  scene/
    FactoryScene.tsx — R3F canvas, instanced meshes, conveyor animation
  hooks/
    useGameLoop.ts        — rAF + 100ms tick + offline progress
    useKeyboardShortcuts.ts
    useDerived.ts         — rates, multipliers, prestige preview
  utils/
    number.ts        — formatting helpers (SI + scientific, decimal.js above 1e15)
  App.tsx
  main.tsx
  index.css
```

## Exponential mechanics cheat sheet

| Concept            | Formula                                              |
|--------------------|------------------------------------------------------|
| Building cost      | `baseCost * growth^owned * planetCost * (1-discount)`|
| Per-building rate  | `baseProduction[res] * count * buildingMult * resourceMult * global * shardMult` |
| Singularity shards | `floor(log10(lifetimeQuanta))`                       |
| Shard multiplier   | `1.5^shards`                                         |
| Quantum Duplication| Special: doubles Miner output on top of everything   |

All math up to ~1e15 stays in JS `number`; above that, `decimal.js` keeps things honest.

## Save format

* Auto-saves to `localStorage` under `quantum-foundry/save/v4` every 10 seconds.
* Manual **Export / Import** as JSON in the Save panel.
* Schema is versioned; mismatched versions trigger a hard reset (intentional —
  no migration toolchain is needed for a v0 build).

## Hotkeys

| Key       | Action                          |
|-----------|---------------------------------|
| `1`–`4`   | Buy 1 of buildings 1..4         |
| `Space`   | Manual click                    |
| `R`       | Research panel                  |
| `E`       | Stats panel                     |
| `S`       | Save / Load panel               |
| `P`       | Prestige                        |
| `Tab`     | Planets                         |
| `Esc`     | Close any open panel            |

## Performance

* One `InstancedMesh` per building shape — up to 1024 buildings per shape.
* 100ms production tick; visual update is per-frame via `useFrame`.
* Memoized selectors via `useShallow` so unrelated state changes don't re-render the whole tree.
* Target: 60fps with 1000+ buildings on a modern laptop.

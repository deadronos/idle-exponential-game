# Progenitor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Quantum Foundry idle game with *Progenitor*, a simulation-leaning von Neumann self-replication game with a procedurally generated star system, travel/fuel logistics, and a Diaspora prestige layer.

**Architecture:** Pure game logic (generation, formulas, engine) separated from React. State lives in a Zustand store persisted to localStorage; the UI is a React shell with an SVG orbital map and panel components. Core math is unit-tested with vitest (TDD).

**Tech Stack:** React 18, TypeScript, Vite, Zustand, Tailwind CSS, framer-motion, decimal.js, vitest. R3F/three removed.

---

## Task 0: Project baseline (branch + deps + test runner)

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`

- [ ] Rename package to `progenitor`, remove `@react-three/fiber`, `@react-three/drei`, `three`, `@types/three`; add `vitest` devDependency; add `"test": "vitest run"` script.
- [ ] Create `vitest.config.ts` with `test: { environment: 'node' }`.
- [ ] Run `npm install && npm test` — expect "No test files found" (runner works).

## Task 1: Seeded RNG and procedural system generation

**Files:**
- Create: `src/game/rng.ts`
- Create: `src/game/generation.ts`
- Test: `src/game/generation.test.ts`

- [ ] Write failing tests: same seed => identical system; different seed =>
  different body names/positions; home body always present at orbit 150;
  9 generated bodies; every body has finite reserves and valid factors;
  modifiers come from the pool.
- [ ] Implement `mulberry32(seed)` (returns `() => number` in [0,1)) and
  helpers `pick`, `range`, `int`.
- [ ] Implement `generateSystem(seed: number): SystemDef` — star type,
  bodies with orbit radius (180..480), angle, type weights, reserves scaled by
  diaspora count (`run`), factors, hazard, optional modifier.
- [ ] Tests pass; commit.

## Task 2: Formula layer

**Files:**
- Create: `src/game/formulas.ts`
- Test: `src/game/formulas.test.ts`

- [ ] Write failing tests: probe cost `10 * 1.15^owned`; travel time
  `dist / (60 * speedMult) * 1000` ms; fuel cost `dist * 0.05 * n *
  fuelMult`; extraction rate = `n * base * bodyFactor * global * shard *
  hazardFactor`; hazardFactor = `1 - hazard * (1 - resist)`; shards =
  `floor(log10(lifetimeMinerals))`; mutation effects fold into multipliers.
- [ ] Implement `Multipliers`, `computeMultipliers`, `probeCost`,
  `travelMs`, `fuelCost`, `extractionRate`, `hazardFactor`,
  `shardsFromLifetime`, `diasporaPreview`.
- [ ] Tests pass; commit.

## Task 3: Simulation engine (tick + transit + build + offline)

**Files:**
- Create: `src/game/engine.ts`
- Test: `src/game/engine.test.ts`

- [ ] Write failing tests: `tick(dtMs)` adds extraction to resources and
  drains body reserves (capped); transit batch with `etaMs <= 0` arrives and
  joins working pool; build queue decrements and increments `probes`; fuel
  shortage blocks launches; offline progress caps at 24 h and reports gains;
  modifiers expire by `expiresAt`.
- [ ] Implement `tick`, `applyOfflineProgress`, `advanceTransits`,
  `advanceBuildQueue`, `applyExtraction`, `expireModifiers`.
- [ ] Tests pass; commit.

## Task 4: Content catalogue (upgrades, research, mutations, events)

**Files:**
- Create: `src/game/content.ts`
- Test: `src/game/content.test.ts`

- [ ] Write failing tests: 5 upgrades, 12 research nodes, >=8 mutations,
  >=5 events; every research prerequisite id exists; effect kinds are valid.
- [ ] Implement catalogues with typed `ResearchEffect` union (extraction
  multiplier, travel speed, fuel efficiency, build speed, hazard resist,
  global extraction, unlock auto-assign).
- [ ] Tests pass; commit.

## Task 5: Zustand store + persistence

**Files:**
- Create: `src/game/state.ts`
- Test: `src/game/state.test.ts`

- [ ] Write failing tests: `buyProbe` respects cost and queue; `send` blocks
  without fuel and creates a transit batch; `recall`/`reassign` move probes;
  `diaspora` resets state, increments run, applies shards + chosen mutation;
  save round-trips through `partialize`/`migrate`.
- [ ] Implement `SaveShape` in `types.ts`, store actions, persist middleware
  (`progenitor/save/v1`).
- [ ] Tests pass; commit.

## Task 6: Game loop and derived hooks

**Files:**
- Create: `src/hooks/useGameLoop.ts`
- Create: `src/hooks/useDerived.ts`
- Create: `src/hooks/useKeyboardShortcuts.ts`
- Create: `src/utils/number.ts` (ported: SI + scientific + decimal.js)

- [ ] `useGameLoop`: rAF + 100 ms tick + offline report on boot.
- [ ] `useDerived`: rates, per-body working/transit/remaining, prestige
  preview, cheapest-action hints.
- [ ] Port number formatting from the old repo.
- [ ] Typecheck passes; commit.

## Task 7: Map + panels UI

**Files:**
- Create: `src/components/TopBar.tsx`
- Create: `src/components/SystemMap.tsx` (SVG orbits, bodies, animated
  transit dots via rAF; click body to select; click space = salvage)
- Create: `src/components/BodyPanel.tsx` (send/recall/reassign, reserves,
  hazard)
- Create: `src/components/FleetPanel.tsx` (global probe counts per body)
- Create: `src/components/ResearchPanel.tsx`, `UpgradesPanel.tsx`
- Create: `src/components/PrestigeModal.tsx` (shards + mutation pick)
- Create: `src/components/EventLog.tsx`, `StatsPanel.tsx`, `SaveLoad.tsx`,
  `NumberDisplay.tsx`

- [ ] Build each component against the store selectors; wire `App.tsx`
  layout and hotkeys; style with Tailwind + existing dark theme.
- [ ] Typecheck passes; commit.

## Task 8: Entry points, styles, docs

**Files:**
- Modify: `index.html` (title Progenitor), `src/index.css`, `src/main.tsx`
- Modify: `README.md` (full rewrite: how to play, architecture)

- [ ] Polish layout, event feed, empty states, prestige modal.
- [ ] Update README and remove all Quantum Foundry references.

## Task 9: Verification

- [ ] `npm test` — all pass, pristine output.
- [ ] `npm run typecheck` — clean.
- [ ] `npm run build` — exit 0.
- [ ] `npm run dev` + browser smoke test (load, buy probe, send probes,
  see extraction, trigger prestige preview) — no console errors.
- [ ] Final commit; summarize with evidence.

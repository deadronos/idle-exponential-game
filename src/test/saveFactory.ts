// Shared test factory for SaveShape / GameSnapshot.
//
// Reused by every test that needs a save-shaped object without spinning up
// the live store. Two builders:
//
//   - makeSave(overrides)  — full SaveShape, ready for engine + persistence
//   - makeSnapshot(overrides) — narrow GameSnapshot, for math-layer unit
//     tests that should not need persistence-only fields (version, lastTick,
//     stats, refineQueue, volatileCap, etc.)
//
// The narrow builder is the regression net for issue #5: it has to type-check
// and run the math layer without a SaveShape wrapper, proving the math
// really only depends on the documented GameSnapshot fields.

import type {
  GameSnapshot,
  SaveShape,
  SystemDef,
} from '../game/types';
import { SAVE_VERSION } from '../game/types';

const EMPTY_RESOURCES = { minerals: 0, volatiles: 0, data: 0 };

/** Full SaveShape with sensible v1 defaults. Optional `system` pre-populates
 *  bodies for every body in the system (home + planets), so engine tests can
 *  index `save.bodies[bodyId]` without first running discovery. */
export function makeSave(
  overrides: Partial<SaveShape> = {},
  system?: SystemDef,
): SaveShape {
  const bodies: SaveShape['bodies'] = {};
  if (system) {
    // Inline fresh literals for each body — a shared `EMPTY_BODY` constant
    // would alias the nested `working`/`consumed`/`transits` across bodies
    // and make every body's state move in lockstep.
    for (const b of [system.home, ...system.bodies]) {
      bodies[b.id] = {
        discovered: true,
        consumed: { minerals: 0, volatiles: 0, data: 0 },
        working: { minerals: 0, volatiles: 0, data: 0 },
        transits: [],
      };
    }
  }
  return {
    version: SAVE_VERSION,
    seed: system?.seed ?? 1,
    run: system?.run ?? 0,
    resources: { ...EMPTY_RESOURCES },
    lifetime: { ...EMPTY_RESOURCES },
    probes: 0,
    buildQueue: { count: 0, etaMs: 0 },
    refineQueue: { pending: 0, etaMs: 0 },
    volatileCap: 5000,
    bodies,
    upgrades: {} as SaveShape['upgrades'],
    research: {},
    mutations: [],
    shards: 0,
    activeModifiers: [],
    nextEventAt: 1e12,
    eventLog: [],
    stats: {
      manualClicks: 0,
      probesBuilt: 0,
      diasporas: 0,
      startedAt: 0,
      probesLost: 0,
    },
    lastTick: 0,
    lastSave: 0,
    ...overrides,
  };
}

/** Narrow GameSnapshot with the 10 fields the math layer reads. Persistence
 *  fields (version, lastTick, refineQueue, volatileCap, stats, …) are
 *  deliberately absent — the math shouldn't need them. */
export function makeSnapshot(overrides: Partial<GameSnapshot> = {}): GameSnapshot {
  return {
    resources: { ...EMPTY_RESOURCES },
    lifetime: { ...EMPTY_RESOURCES },
    probes: 0,
    buildQueue: { count: 0, etaMs: 0 },
    bodies: {},
    upgrades: {} as GameSnapshot['upgrades'],
    research: {},
    mutations: [],
    shards: 0,
    activeModifiers: [],
    ...overrides,
  };
}

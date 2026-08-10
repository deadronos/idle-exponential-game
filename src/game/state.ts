// Progenitor — Zustand store with persistence.
// The store owns the SaveShape; the engine owns the simulation math.

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { MUTATIONS, MUTATION_IDS, RESEARCH, UPGRADES } from './content';
import { tick as engineTick } from './engine';
import {
  buildTimeMs,
  computeMultipliers,
  diasporaPreview,
  DEFAULT_VOLATILE_CAP,
  distance,
  fuelCost,
  probeCost,
  REFINE_BATCH_MS,
  REFINE_RATIO,
  SCOUT_FUEL_MULT,
  skimRebate,
  travelMs,
  volatileCap,
} from './formulas';
import { generateSystem } from './generation';
import {
  SAVE_VERSION,
  type BodyDef,
  type BodyState,
  type MutationId,
  type Multipliers,
  type ResourceKey,
  type SaveShape,
  type SystemDef,
  type TaskKey,
  type TransitBatch,
  type UpgradeId,
} from './types';

export const SAVE_KEY = 'progenitor/save/v' + SAVE_VERSION;
const RESOURCES: ResourceKey[] = ['minerals', 'volatiles', 'data'];

const systemCache = new Map<string, SystemDef>();

function getSystem(seed: number, run: number): SystemDef {
  const key = `${seed}:${run}`;
  let system = systemCache.get(key);
  if (!system) {
    system = generateSystem(seed, run);
    systemCache.set(key, system);
  }
  return system;
}

function emptyBodyState(discovered = false): BodyState {
  return {
    discovered,
    consumed: { minerals: 0, volatiles: 0, data: 0 },
    working: { minerals: 0, volatiles: 0, data: 0 },
    transits: [],
  };
}

function emptySave(seed = 1, run = 0): SaveShape {
  const system = getSystem(seed, run);
  const bodies: SaveShape['bodies'] = {};
  for (const body of [system.home, ...system.bodies]) {
    // The Foundry is always known; everything else starts behind the fog.
    bodies[body.id] = emptyBodyState(body.id === 'home');
  }
  return {
    version: SAVE_VERSION,
    seed,
    run,
    resources: { minerals: 0, volatiles: 150, data: 0 },
    lifetime: { minerals: 0, volatiles: 0, data: 0 },
    probes: 1,
    buildQueue: { count: 0, etaMs: 0 },
    refineQueue: { pending: 0, etaMs: 0 },
    volatileCap: DEFAULT_VOLATILE_CAP,
    bodies,
    upgrades: {} as SaveShape['upgrades'],
    research: {},
    mutations: [],
    shards: 0,
    activeModifiers: [],
    nextEventAt: Date.now() + 120_000 + Math.floor(Math.random() * 180_000),
    eventLog: [],
    stats: { manualClicks: 0, probesBuilt: 0, diasporas: 0, startedAt: Date.now(), probesLost: 0 },
    lastTick: Date.now(),
    lastSave: Date.now(),
  };
}

function nextSeed(seed: number, run: number): number {
  const next = (Math.imul(seed >>> 0, 2654435761) + run + 1) >>> 0;
  return next === 0 ? 1 : next;
}

let nextTransitId = 1;

function deployedCount(s: SaveShape): number {
  let total = 0;
  for (const key of Object.keys(s.bodies)) {
    const bs = s.bodies[key];
    total += bs.working.minerals + bs.working.volatiles + bs.working.data;
    for (const t of bs.transits) total += t.count;
  }
  return total;
}

function canAfford(resources: SaveShape['resources'], cost: Partial<Record<ResourceKey, number>>): boolean {
  for (const key of RESOURCES) {
    if ((cost[key] ?? 0) > resources[key]) return false;
  }
  return true;
}

function pay(
  resources: SaveShape['resources'],
  cost: Partial<Record<ResourceKey, number>>,
): SaveShape['resources'] {
  const next = { ...resources };
  for (const key of RESOURCES) {
    if (cost[key]) next[key] = Math.max(0, next[key] - (cost[key] as number));
  }
  return next;
}

export interface Actions {
  tick: (deltaMs: number) => void;
  manualClick: (amount: number) => void;
  buyProbe: () => boolean;
  send: (bodyId: string, task: TaskKey, count: number) => boolean;
  sendScout: (bodyId: string) => boolean;
  recall: (bodyId: string, task: TaskKey, count: number) => boolean;
  reassign: (fromId: string, task: TaskKey, toId: string, newTask: TaskKey, count: number) => boolean;
  autoAssign: () => boolean;
  buyUpgrade: (id: UpgradeId) => boolean;
  buyResearch: (id: string) => boolean;
  refineVolatiles: (volatileCount: number) => boolean;
  diaspora: (mutationId: MutationId) => boolean;
  reset: () => void;
  importSave: (save: SaveShape) => void;
  flush: () => void;
}

export type Store = SaveShape & Actions;

// --- Launch helper ----------------------------------------------------------
// All four "move probes through space" actions (send / sendScout / recall /
// reassign) used to be 90% the same: cap count by a source pool, look up
// distance, charge fuel, package a TransitBatch, optionally skim, and apply.
// `tryLaunch` is the single source of truth for that math; the actions just
// pick a source pool + destination, check fuel affordability, and commit the
// plan to the store.

interface LaunchPlan {
  /** Probes that will actually travel, `min(count, sourcePool.available)`. */
  actual: number;
  /** Volatiles burned by this launch, before skim. */
  fuel: number;
  /** Travel time in ms. */
  etaMs: number;
  /** Batch payload (no runtime `id`; the caller assigns one). */
  batch: Omit<TransitBatch, 'id'>;
  /** Volatiles refunded by atmospheric skim at the source body (0 for
   *  outbound from home, 0 for ineligible bodies). Net fuel cost is
   *  `fuel - skim`. */
  skim: number;
}

interface LaunchOpts {
  system: SystemDef;
  from: BodyDef | 'home';
  to: BodyDef | 'home';
  task: TaskKey;
  /** Desired number of probes. Capped by `sourcePool.available`. */
  count: number;
  /** Any object exposing an `available` count. Lets callers point at the
   *  idle pool (`{ available: state.probes - deployedCount(state) }`) or a
   *  body's working pool (`{ available: state.bodies[id].working[task] }`)
   *  without tryLaunch needing to know which. */
  sourcePool: { available: number };
  mult: Pick<Multipliers, 'fuelEfficiency' | 'travelSpeed'>;
  /** Extra fuel multiplier (e.g. SCOUT_FUEL_MULT). Defaults to 1. */
  fuelMult?: number;
  /** Mark this batch as a scout: reveals the destination on arrival and
   *  consumes the probes instead of joining the working pool. */
  scout?: boolean;
}

/**
 * Plan a probe launch from A to B on task T. Returns `null` if no probes
 * are available from the source pool — the caller still has to check fuel
 * affordability against `state.resources.volatiles` before committing.
 */
function tryLaunch(opts: LaunchOpts): LaunchPlan | null {
  const { system, from, to, task, count, sourcePool, mult } = opts;
  const fuelMult = opts.fuelMult ?? 1;
  const scout = opts.scout ?? false;
  const actual = Math.min(count, sourcePool.available);
  if (actual <= 0) return null;
  const fromDef = from === 'home' ? system.home : from;
  const toDef = to === 'home' ? system.home : to;
  const dist = distance(fromDef, toDef);
  const fuel = fuelCost(dist, actual, mult.fuelEfficiency) * fuelMult;
  const etaMs = travelMs(dist, mult.travelSpeed);
  const skim = from === 'home' ? 0 : skimRebate(fromDef, dist, actual);
  const batch: Omit<TransitBatch, 'id'> = {
    from: fromDef.id,
    to: toDef.id,
    task,
    count: actual,
    etaMs,
    totalMs: etaMs,
  };
  if (scout) batch.scout = true;
  return { actual, fuel, etaMs, batch, skim };
}

const fallbackStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

export const useGame = create<Store>()(
  persist(
    (set, get) => ({
      ...emptySave(),

      tick: (deltaMs) => {
        if (deltaMs <= 0) return;
        const state = get();
        const system = getSystem(state.seed, state.run);
        const dt = Math.min(60_000, deltaMs);
        engineTick(state, system, dt, Date.now());
        // Engine mutates in place; give React fresh references so every
        // selector sees the change. The save is small, so a JSON snapshot
        // at 10Hz is negligible (functions in actions are dropped).
        set(JSON.parse(JSON.stringify(state)));
      },

      manualClick: (amount) => {
        set((s) => ({
          resources: { ...s.resources, minerals: s.resources.minerals + amount },
          lifetime: { ...s.lifetime, minerals: s.lifetime.minerals + amount },
          stats: { ...s.stats, manualClicks: s.stats.manualClicks + 1 },
        }));
      },

      buyProbe: () => {
        const state = get();
        const mult = computeMultipliers(state);
        const cost = probeCost(state.probes, mult.probeCostDiscount);
        if (state.resources.minerals < cost) return false;
        set((s) => {
          const queue = { ...s.buildQueue };
          if (queue.count === 0) queue.etaMs = buildTimeMs(mult.buildSpeed);
          queue.count += 1;
          return {
            resources: { ...s.resources, minerals: s.resources.minerals - cost },
            buildQueue: queue,
            stats: { ...s.stats, probesBuilt: s.stats.probesBuilt + 1 },
          };
        });
        return true;
      },

      send: (bodyId, task, count) => {
        const state = get();
        if (bodyId === 'home' || count <= 0) return false;
        const system = getSystem(state.seed, state.run);
        const body = system.bodies.find((b) => b.id === bodyId);
        if (!body) return false;
        const mult = computeMultipliers(state);
        const plan = tryLaunch({
          system,
          from: 'home',
          to: body,
          task,
          count,
          sourcePool: { available: state.probes - deployedCount(state) },
          mult,
        });
        if (!plan) return false;
        if (state.resources.volatiles < plan.fuel) return false;
        set((s) => ({
          resources: { ...s.resources, volatiles: s.resources.volatiles - plan.fuel },
          bodies: {
            ...s.bodies,
            [bodyId]: {
              ...s.bodies[bodyId],
              transits: [
                ...s.bodies[bodyId].transits,
                { ...plan.batch, id: nextTransitId++ },
              ],
            },
          },
        }));
        return true;
      },

      sendScout: (bodyId) => {
        const state = get();
        if (bodyId === 'home') return false;
        const system = getSystem(state.seed, state.run);
        const body = system.bodies.find((b) => b.id === bodyId);
        if (!body) return false;
        // Already discovered: scouting again is a no-op (return false so the
        // UI can disable the button), but don't take fuel.
        if (state.bodies[bodyId]?.discovered) return false;
        const mult = computeMultipliers(state);
        const plan = tryLaunch({
          system,
          from: 'home',
          to: body,
          task: 'minerals',
          count: 1,
          sourcePool: { available: state.probes - deployedCount(state) },
          mult,
          fuelMult: SCOUT_FUEL_MULT,
          scout: true,
        });
        if (!plan) return false;
        if (state.resources.volatiles < plan.fuel) return false;
        set((s) => ({
          resources: { ...s.resources, volatiles: s.resources.volatiles - plan.fuel },
          bodies: {
            ...s.bodies,
            [bodyId]: {
              ...s.bodies[bodyId],
              transits: [
                ...s.bodies[bodyId].transits,
                { ...plan.batch, id: nextTransitId++ },
              ],
            },
          },
        }));
        return true;
      },

      recall: (bodyId, task, count) => {
        const state = get();
        if (count <= 0) return false;
        const system = getSystem(state.seed, state.run);
        const body = system.bodies.find((b) => b.id === bodyId);
        if (!body) return false;
        const mult = computeMultipliers(state);
        const plan = tryLaunch({
          system,
          from: body,
          to: 'home',
          task,
          count,
          sourcePool: { available: state.bodies[bodyId].working[task] },
          mult,
        });
        if (!plan) return false;
        if (state.resources.volatiles < plan.fuel) return false;
        set((s) => {
          // Atmospheric skim on departure (gas/ice only). Capped by the depot.
          const cap = volatileCap(s);
          const next = Math.min(cap, s.resources.volatiles - plan.fuel + plan.skim);
          return {
            resources: { ...s.resources, volatiles: next },
            bodies: {
              ...s.bodies,
              [bodyId]: {
                ...s.bodies[bodyId],
                working: {
                  ...s.bodies[bodyId].working,
                  [task]: s.bodies[bodyId].working[task] - plan.actual,
                },
                transits: [
                  ...s.bodies[bodyId].transits,
                  { ...plan.batch, id: nextTransitId++ },
                ],
              },
            },
          };
        });
        return true;
      },

      reassign: (fromId, task, toId, newTask, count) => {
        const state = get();
        if (fromId === toId || count <= 0 || toId === 'home') return false;
        const system = getSystem(state.seed, state.run);
        const from = system.bodies.find((b) => b.id === fromId);
        const to = system.bodies.find((b) => b.id === toId);
        if (!from || !to) return false;
        const mult = computeMultipliers(state);
        const plan = tryLaunch({
          system,
          from,
          to,
          task: newTask,
          count,
          sourcePool: { available: state.bodies[fromId].working[task] },
          mult,
        });
        if (!plan) return false;
        if (state.resources.volatiles < plan.fuel) return false;
        set((s) => {
          // Skim from the departing body; same as recall.
          const cap = volatileCap(s);
          const next = Math.min(cap, s.resources.volatiles - plan.fuel + plan.skim);
          return {
            resources: { ...s.resources, volatiles: next },
            bodies: {
              ...s.bodies,
              [fromId]: {
                ...s.bodies[fromId],
                working: {
                  ...s.bodies[fromId].working,
                  [task]: s.bodies[fromId].working[task] - plan.actual,
                },
              },
              [toId]: {
                ...s.bodies[toId],
                transits: [
                  ...s.bodies[toId].transits,
                  { ...plan.batch, id: nextTransitId++ },
                ],
              },
            },
          };
        });
        return true;
      },

      autoAssign: () => {
        const state = get();
        const mult = computeMultipliers(state);
        if (!mult.autoAssign) return false;
        const system = getSystem(state.seed, state.run);
        let idle = state.probes - deployedCount(state);
        if (idle <= 0) return false;
        const best = (res: ResourceKey) => {
          const candidates = system.bodies
            .filter((b) => {
              const remaining =
                b.reserves[res] - (state.bodies[b.id]?.consumed[res] ?? 0);
              return remaining > 0 && b.factors[res] > 0;
            })
            .sort((a, b) => b.factors[res] - a.factors[res]);
          return candidates[0]?.id;
        };
        const plan: Array<[string, TaskKey, number]> = [
          [best('minerals') ?? '', 'minerals', Math.ceil(idle * 0.5)],
          [best('volatiles') ?? '', 'volatiles', Math.ceil(idle * 0.3)],
          [best('data') ?? '', 'data', idle],
        ];
        for (const [bodyId, task, count] of plan) {
          if (!bodyId || count <= 0) continue;
          if (!get().send(bodyId, task, count)) break;
          idle = get().probes - deployedCount(get());
        }
        return true;
      },

      buyUpgrade: (id) => {
        const state = get();
        if (state.upgrades[id]) return false;
        const def = UPGRADES[id];
        if (!def || !canAfford(state.resources, def.cost)) return false;
        if (def.effect.kind === 'volatileCap') {
          const newCap = def.effect.value;
          set((s) => ({
            resources: pay(s.resources, def.cost),
            upgrades: { ...s.upgrades, [id]: true },
            volatileCap: newCap,
            stats: { ...s.stats, probesBuilt: s.stats.probesBuilt },
          }));
        } else {
          set((s) => ({
            resources: pay(s.resources, def.cost),
            upgrades: { ...s.upgrades, [id]: true },
            stats: { ...s.stats, probesBuilt: s.stats.probesBuilt },
          }));
        }
        return true;
      },

      buyResearch: (id) => {
        const state = get();
        if (state.research[id]) return false;
        const def = RESEARCH.find((r) => r.id === id);
        if (!def) return false;
        for (const req of def.requires) {
          if (!state.research[req]) return false;
        }
        if (!canAfford(state.resources, def.cost)) return false;
        set((s) => ({
          resources: pay(s.resources, def.cost),
          research: { ...s.research, [id]: true },
        }));
        return true;
      },

      refineVolatiles: (volatileCount) => {
        const state = get();
        if (volatileCount <= 0) return false;
        if (!state.research['met.refinery']) return false;
        const mineralCost = volatileCount * REFINE_RATIO;
        if (state.resources.minerals < mineralCost) return false;
        // No cap check on the queue itself — pending delivery is what's
        // already paid for. The engine clamps to the depot when it grants.
        set((s) => {
          const q = { ...s.refineQueue };
          q.pending += volatileCount;
          if (q.etaMs <= 0) q.etaMs = REFINE_BATCH_MS;
          return {
            resources: { ...s.resources, minerals: s.resources.minerals - mineralCost },
            refineQueue: q,
          };
        });
        return true;
      },

      diaspora: (mutationId) => {
        const state = get();
        const preview = diasporaPreview(state);
        if (!preview.ready || !MUTATION_IDS.includes(mutationId)) return false;
        const fresh = emptySave(nextSeed(state.seed, state.run), state.run + 1);
        fresh.shards = state.shards + preview.newShards;
        fresh.mutations = [...state.mutations, mutationId];
        const startBonus = fresh.mutations.reduce(
          (acc, mid) => {
            const m = MUTATIONS[mid];
            if (m && m.effect.kind === 'startProbes') return acc + m.effect.value;
            return acc;
          },
          0,
        );
        fresh.probes = 1 + startBonus;
        fresh.stats = {
          ...state.stats,
          diasporas: state.stats.diasporas + 1,
        };
        set({ ...fresh, lastTick: Date.now(), lastSave: Date.now() });
        return true;
      },

      reset: () => set({ ...emptySave() }),

      importSave: (save) => {
        if (!save || save.version !== SAVE_VERSION) return;
        set({ ...save, lastTick: Date.now() });
      },

      flush: () => {
        useGame.persist?.rehydrate?.();
      },
    }),
    {
      name: SAVE_KEY,
      version: SAVE_VERSION,
      storage: createJSONStorage(() =>
        typeof localStorage !== 'undefined' ? localStorage : fallbackStorage,
      ),
      partialize: (state) => {
        const {
          tick: _t,
          manualClick: _m,
          buyProbe: _b,
          send: _s,
          sendScout: _ss,
          recall: _r,
          reassign: _ra,
          autoAssign: _a,
          buyUpgrade: _u,
          buyResearch: _r2,
          diaspora: _d,
          reset: _rs,
          importSave: _i,
          flush: _f,
          ...rest
        } = state;
        return rest;
      },
      migrate: (persisted, fromVersion) => {
        if (!persisted || fromVersion !== SAVE_VERSION) return emptySave();
        return persisted as SaveShape;
      },
    },
  ),
);

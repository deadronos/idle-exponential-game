// Quantum Foundry — Zustand store with persist middleware.
//
// We persist the entire SaveShape to localStorage under a versioned key, so
// future schema migrations can detect a stale save and reset safely.

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { BUILDING_ORDER, BUILDINGS } from './buildings';
import { UPGRADE_ORDER, UPGRADES } from './upgrades';
import { PLANET_ORDER, PLANETS } from './planets';
import { RESEARCH } from './research';
import { buildingCost, computeMultipliers, prestigePreview, totalProduction } from './formulas';
import { SAVE_VERSION, type BuildingId, type PlanetId, type SaveShape } from './types';

const SAVE_KEY = 'quantum-foundry/save/v' + SAVE_VERSION;

function emptySave(): SaveShape {
  const buildings = {} as SaveShape['buildings'];
  BUILDING_ORDER.forEach((id) => {
    buildings[id] = { owned: 0, lifetime: 0 };
  });

  const upgrades = {} as SaveShape['upgrades'];
  UPGRADE_ORDER.forEach((id) => {
    upgrades[id] = undefined;
  });

  const colonized: SaveShape['planets']['colonized'] = {
    home: true,
    volcanic: undefined,
    crystal: undefined,
  };
  PLANET_ORDER.forEach((id) => {
    if (id !== 'home') colonized[id] = undefined;
  });

  return {
    version: SAVE_VERSION,
    resources: { quanta: 0, energy: 0, matter: 0 },
    lifetime: { quanta: 0, energy: 0, matter: 0 },
    buildings,
    upgrades,
    research: { purchased: {} },
    planets: { colonized, active: 'home' },
    shards: 0,
    lastTick: Date.now(),
    lastSave: Date.now(),
    stats: { manualClicks: 0, totalPurchased: 0, startedAt: Date.now() },
  };
}

export interface Actions {
  /** Apply a tick (production accumulation). Called from the game loop. */
  tick: (deltaMs: number) => void;
  /** Manual click — grants bonus Quanta. */
  manualClick: (amount: number) => void;
  /** Buy a building N times. */
  buyBuilding: (id: BuildingId, count: number) => void;
  /** Buy an upgrade (one-shot). */
  buyUpgrade: (id: keyof SaveShape['upgrades']) => void;
  /** Buy a research node. */
  buyResearch: (id: string) => void;
  /** Switch active planet (only if colonized). */
  setActivePlanet: (id: PlanetId) => void;
  /** Colonize a new planet if affordable. */
  colonizePlanet: (id: PlanetId) => void;
  /** Singularity reset. Returns shards gained. */
  prestige: () => { gained: number };
  /** Hard reset to a fresh save. */
  reset: () => void;
  /** Replace the entire save (import). */
  importSave: (save: SaveShape) => void;
  /** Force rehydrate from storage (manual flush hook). */
  flush: () => void;
}

export type Store = SaveShape & Actions;

// --- Helpers ------------------------------------------------------------------

function clean(v: number): number {
  if (!Number.isFinite(v)) return 0;
  if (Math.abs(v) < 1e-9) return 0;
  return v < 0 ? 0 : v;
}

function roundResource(v: number): number {
  if (v >= 1e15) return Math.floor(v);
  if (v >= 1e6) return Math.round(v);
  return Math.round(v * 100) / 100;
}

// --- Store --------------------------------------------------------------------

export const useGame = create<Store>()(
  persist(
    (set, get) => ({
      ...emptySave(),

      tick: (deltaMs) => {
        if (deltaMs <= 0) return;
        const state = get();
        // Cap delta to avoid huge jumps after tab-restore. Ticks are also
        // rate-limited in the game loop, so this is just belt-and-suspenders.
        const deltaSec = Math.min(60, deltaMs / 1000);
        const mult = computeMultipliers(state);
        const prod = totalProduction(state.buildings, mult);
        const next = { ...state.resources };
        const lifetime = { ...state.lifetime };
        (Object.keys(prod) as Array<keyof typeof prod>).forEach((k) => {
          const v = (prod[k] ?? 0) * deltaSec;
          next[k] = roundResource(clean(next[k] + v));
          lifetime[k] = lifetime[k] + v;
        });
        set({ resources: next, lifetime, lastTick: Date.now() });
      },

      manualClick: (amount) => {
        set((s) => ({
          resources: { ...s.resources, quanta: roundResource(clean(s.resources.quanta + amount)) },
          lifetime: { ...s.lifetime, quanta: s.lifetime.quanta + amount },
          stats: { ...s.stats, manualClicks: s.stats.manualClicks + 1 },
        }));
      },

      buyBuilding: (id, count) => {
        const state = get();
        const def = BUILDINGS[id];
        if (!def || count <= 0) return;

        const mult = computeMultipliers(state);
        const planet = PLANETS[state.planets.active];

        let total = 0;
        for (let i = 0; i < count; i++) {
          const c = buildingCost(
            def.baseCost,
            state.buildings[id].owned + i,
            def.growth,
            mult.costDiscount,
            planet.costMultiplier,
          );
          if (!Number.isFinite(c)) break;
          total += c;
        }
        if (total <= 0) return;
        if (state.resources.quanta < total) return;

        set((s) => ({
          resources: { ...s.resources, quanta: roundResource(clean(s.resources.quanta - total)) },
          buildings: {
            ...s.buildings,
            [id]: {
              owned: s.buildings[id].owned + count,
              lifetime: s.buildings[id].lifetime + count,
            },
          },
          stats: { ...s.stats, totalPurchased: s.stats.totalPurchased + count },
        }));
      },

      buyUpgrade: (id) => {
        const state = get();
        if (state.upgrades[id]) return;
        const def = UPGRADES[id];
        if (!def) return;
        if (state.resources.quanta < def.cost) return;
        set((s) => ({
          resources: { ...s.resources, quanta: roundResource(clean(s.resources.quanta - def.cost)) },
          upgrades: { ...s.upgrades, [id]: true },
          stats: { ...s.stats, totalPurchased: s.stats.totalPurchased + 1 },
        }));
      },

      buyResearch: (id) => {
        const state = get();
        if (state.research.purchased[id]) return;
        const def = RESEARCH.find((r) => r.id === id);
        if (!def) return;
        for (const req of def.requires) {
          if (!state.research.purchased[req]) return;
        }
        if (state.resources.quanta < def.cost) return;
        set((s) => ({
          resources: { ...s.resources, quanta: roundResource(clean(s.resources.quanta - def.cost)) },
          research: {
            purchased: { ...s.research.purchased, [id]: true },
          },
          stats: { ...s.stats, totalPurchased: s.stats.totalPurchased + 1 },
        }));
      },

      setActivePlanet: (id) => {
        set((s) => {
          if (!s.planets.colonized[id]) return s;
          return { planets: { ...s.planets, active: id } };
        });
      },

      colonizePlanet: (id) => {
        const state = get();
        const def = PLANETS[id];
        if (!def || state.planets.colonized[id]) return;
        if (state.resources.quanta < def.cost) return;
        set((s) => ({
          resources: { ...s.resources, quanta: roundResource(clean(s.resources.quanta - def.cost)) },
          planets: {
            colonized: { ...s.planets.colonized, [id]: true },
            active: id,
          },
        }));
      },

      prestige: () => {
        const state = get();
        const preview = prestigePreview(state);
        if (preview.newShards <= 0) return { gained: 0 };
        const fresh = emptySave();
        set({
          ...fresh,
          shards: state.shards + preview.newShards,
          lastTick: Date.now(),
          lastSave: Date.now(),
          stats: { ...state.stats, startedAt: state.stats.startedAt },
        });
        return { gained: preview.newShards };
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
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => {
        // Persist only the SaveShape; actions are re-attached on rehydrate.
        const {
          tick: _t,
          manualClick: _m,
          buyBuilding: _b,
          buyUpgrade: _u,
          buyResearch: _r,
          setActivePlanet: _sp,
          colonizePlanet: _cp,
          prestige: _p,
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

// --- Selectors ----------------------------------------------------------------

export const selectResources = (s: Store) => s.resources;
export const selectBuildings = (s: Store) => s.buildings;
export const selectUpgrades = (s: Store) => s.upgrades;
export const selectResearch = (s: Store) => s.research;
export const selectPlanets = (s: Store) => s.planets;
export const selectShards = (s: Store) => s.shards;
export const selectStats = (s: Store) => s.stats;

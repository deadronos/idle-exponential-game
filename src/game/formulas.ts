// Quantum Foundry — math layer.
//
// All numbers are kept as JS `number` until they exceed ~1e15, at which
// point precision becomes a concern. Above that threshold we route through
// `bigPow` / `bigLog` helpers that use `decimal.js` for arbitrary precision.
//
// Every exponential mechanic in the game is described here. Comments spell
// out the formula so the curve is easy to tune.

import Decimal from 'decimal.js';
import { BUILDINGS, BUILDING_ORDER } from './buildings';
import { UPGRADES, UPGRADE_ORDER } from './upgrades';
import { RESEARCH } from './research';
import { PLANETS } from './planets';
import type {
  BuildingId,
  Multipliers,
  PlanetId,
  ResearchDef,
  ResourceKey,
  SaveShape,
  UpgradeId,
} from './types';

// --- Exponential building cost -------------------------------------------------

/**
 * Cost curve: `cost = baseCost * growth^owned`.
 * This is the canonical idle-game exponential — each purchase is 15% more
 * expensive than the last by default. With growth=1.15, buying ~10 doubles
 * the price; ~30 quadruples it. That curve is what creates the "feel" of
 * exponential growth, and it is also what the prestige layer resets.
 */
export function buildingCost(
  baseCost: number,
  owned: number,
  growth = 1.15,
  costDiscount = 0,
  costMultiplier = 1,
): number {
  const exp = Math.pow(growth, owned);
  return baseCost * exp * costMultiplier * (1 - costDiscount);
}

/** Future cost after N additional purchases (used for ROI tooltips). */
export function buildingCostAfter(
  baseCost: number,
  owned: number,
  additional: number,
  growth = 1.15,
  costDiscount = 0,
  costMultiplier = 1,
): number {
  let total = 0;
  for (let i = 0; i < additional; i++) {
    total += buildingCost(baseCost, owned + i, growth, costDiscount, costMultiplier);
  }
  return total;
}

// --- Production ---------------------------------------------------------------

/**
 * Per-building output (units/second) for a given building id.
 * production = baseProduction[res] * buildingMult * resourceMult * globalMult
 *
 * `buildingMult` already folds in: building-specific upgrades, research
 * targeting that building, the global production bonus, the shard multiplier,
 * and the active planet's production multiplier.
 */
export function buildingOutput(
  id: BuildingId,
  count: number,
  mult: Multipliers,
): Partial<Record<ResourceKey, number>> {
  if (count <= 0) return {};
  const def = BUILDINGS[id];
  const out: Partial<Record<ResourceKey, number>> = {};
  const base = def.baseProduction;

  // Quantum Duplication: special case — Miner doubles on top of everything else.
  const dup = mult.duplication && id === 'miner' ? 2 : 1;

  (Object.keys(base) as ResourceKey[]).forEach((res) => {
    const v = base[res] ?? 0;
    if (v === 0) return;
    const value =
      v *
      count *
      mult.building[id] *
      mult.resource[res] *
      mult.global *
      mult.shardMult *
      dup;
    out[res] = value;
  });
  return out;
}

/** Aggregate per-second production across all buildings. */
export function totalProduction(
  buildings: SaveShape['buildings'],
  mult: Multipliers,
): Record<ResourceKey, number> {
  const totals: Record<ResourceKey, number> = { quanta: 0, energy: 0, matter: 0 };
  for (const id of BUILDING_ORDER) {
    const count = buildings[id].owned;
    const out = buildingOutput(id, count, mult);
    (Object.keys(out) as ResourceKey[]).forEach((res) => {
      totals[res] += out[res] ?? 0;
    });
  }
  return totals;
}

// --- Multiplier aggregation ---------------------------------------------------

/**
 * Fold every source of multipliers into one structure. This is the function
 * that is recomputed on every state-changing action (purchase, research, etc.)
 * so the per-tick calculation is cheap.
 */
export function computeMultipliers(save: SaveShape): Multipliers {
  const building: Record<BuildingId, number> = {
    miner: 1,
    reactor: 1,
    fabricator: 1,
    dysonNode: 1,
  };
  const resource: Record<ResourceKey, number> = {
    quanta: 1,
    energy: 1,
    matter: 1,
  };
  let costDiscount = 0;
  let global = 1;
  let duplication = false;

  // One-shot upgrades.
  UPGRADE_ORDER.forEach((uid: UpgradeId) => {
    if (!save.upgrades[uid]) return;
    const u = UPGRADES[uid];
    if (u.buildingMultiplier) {
      Object.entries(u.buildingMultiplier).forEach(([bid, v]) => {
        building[bid as BuildingId] *= v ?? 1;
      });
    }
    if (u.resourceMultiplier) {
      Object.entries(u.resourceMultiplier).forEach(([rid, v]) => {
        resource[rid as ResourceKey] *= v ?? 1;
      });
    }
  });

  // Research effects.
  RESEARCH.forEach((r: ResearchDef) => {
    if (!save.research.purchased[r.id]) return;
    const e = r.effect;
    switch (e.kind) {
      case 'buildingMultiplier':
        building[e.target] *= e.value;
        break;
      case 'resourceMultiplier':
        resource[e.target] *= e.value;
        break;
      case 'globalProduction':
        global *= e.value;
        break;
      case 'costDiscount':
        costDiscount = Math.min(0.9, costDiscount + e.value);
        break;
      case 'doubleMiner':
        duplication = true;
        break;
    }
  });

  // Planet multipliers.
  const active: PlanetId = save.planets.active;
  const planet = PLANETS[active];
  if (planet?.productionMultiplier) {
    Object.entries(planet.productionMultiplier).forEach(([rid, v]) => {
      resource[rid as ResourceKey] *= v ?? 1;
    });
  }

  const shardMult = Math.pow(1.5, save.shards);

  return {
    building,
    resource,
    costDiscount,
    global,
    shardMult,
    offlineCapMs: 24 * 60 * 60 * 1000,
    duplication,
  };
}

// --- Prestige -----------------------------------------------------------------

/**
 * Singularity shard gain from a hard reset.
 * `shards = floor(log10(totalQuanta))`. Doubles your multiplier per shard.
 *
 * We use Decimal for the log so it works at any scale (1e15, 1e100, ...).
 */
export function shardsFromTotal(totalQuanta: number): number {
  if (totalQuanta <= 0) return 0;
  const d = new Decimal(totalQuanta);
  // Decimal.log gives base-10; we floor and clamp at 0.
  const shards = d.log().floor().toNumber();
  return Math.max(0, shards);
}

/** Preview what a reset would yield without committing. */
export function prestigePreview(save: SaveShape): {
  newShards: number;
  totalShards: number;
  nextMult: number;
} {
  const gained = shardsFromTotal(save.lifetime.quanta);
  const total = save.shards + gained;
  return {
    newShards: gained,
    totalShards: total,
    nextMult: Math.pow(1.5, total),
  };
}

// --- Big-number helpers (for UI thresholds above 1e15) ------------------------

/** Integer power of a number, falling back to Decimal when the result overflows. */
export function bigPow(base: number, exp: number): number {
  if (exp <= 0) return 1;
  if (exp < 60) return Math.pow(base, exp);
  return new Decimal(base).pow(exp).toNumber();
}

/** Base-10 log via Decimal for high values. */
export function bigLog10(v: number): number {
  if (v <= 0) return 0;
  if (v < 1e15) return Math.log10(v);
  return new Decimal(v).log().toNumber();
}

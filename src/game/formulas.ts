// Progenitor — math layer. All curves and multipliers live here so the
// simulation (engine) and UI (hooks) share one source of truth.

import Decimal from 'decimal.js';
import { MUTATIONS, RESEARCH, UPGRADES, UPGRADE_ORDER } from './content';
import type {
  BodyDef,
  Multipliers,
  ResourceKey,
  SaveShape,
} from './types';

export const PROBE_BASE_COST = 10;
export const PROBE_COST_GROWTH = 1.15;
export const BASE_SPEED_PX_S = 60;
export const FUEL_PER_PX = 0.05;
export const BASE_RATE: Record<ResourceKey, number> = {
  minerals: 1,
  volatiles: 1,
  data: 0.25,
};
export const BUILD_TIME_BASE_MS = 5000;
export const DIASPORA_THRESHOLD = 100_000;
/** Scouts cost extra fuel on top of the outbound burn — they're a recon
 *  probe variant, not a free ping. */
export const SCOUT_FUEL_MULT = 1.5;

interface OrbitPos {
  orbitRadius: number;
  orbitAngle: number;
}

/** Straight-line distance between two bodies on the orbital map. */
export function distance(a: OrbitPos, b: OrbitPos): number {
  const ax = Math.cos(a.orbitAngle) * a.orbitRadius;
  const ay = Math.sin(a.orbitAngle) * a.orbitRadius;
  const bx = Math.cos(b.orbitAngle) * b.orbitRadius;
  const by = Math.sin(b.orbitAngle) * b.orbitRadius;
  return Math.hypot(ax - bx, ay - by);
}

/**
 * Probe cost curve: `cost = base * growth^owned * (1 - discount)`.
 * Buying a probe IS replication; each copy is harder to coordinate.
 */
export function probeCost(owned: number, discount = 0): number {
  return PROBE_BASE_COST * Math.pow(PROBE_COST_GROWTH, owned) * (1 - discount);
}

/** Travel time in ms for a given distance, scaled by speed multipliers. */
export function travelMs(dist: number, speedMult = 1): number {
  return (dist / (BASE_SPEED_PX_S * speedMult)) * 1000;
}

/** Volatiles burned to launch `count` probes across `dist`. */
export function fuelCost(dist: number, count: number, fuelMult = 1): number {
  return dist * FUEL_PER_PX * count * fuelMult;
}

/** Effective extraction multiplier after hazard mitigation. */
export function hazardFactor(hazard: number, resist: number): number {
  return 1 - hazard * (1 - Math.min(1, resist));
}

/** Per-second extraction for `count` probes at a body. */
export function extractionRate(
  count: number,
  res: ResourceKey,
  bodyFactor: number,
  mult: Pick<Multipliers, 'extraction' | 'global' | 'shardMult'>,
  hazardF: number,
): number {
  return (
    count *
    BASE_RATE[res] *
    bodyFactor *
    mult.extraction[res] *
    mult.global *
    mult.shardMult *
    hazardF
  );
}

/** What is left to extract from a body, given what has been consumed. */
export function remainingReserves(
  body: BodyDef,
  consumed: Record<ResourceKey, number>,
): Record<ResourceKey, number> {
  return {
    minerals: Math.max(0, body.reserves.minerals - (consumed.minerals ?? 0)),
    volatiles: Math.max(0, body.reserves.volatiles - (consumed.volatiles ?? 0)),
    data: Math.max(0, body.reserves.data - (consumed.data ?? 0)),
  };
}

/** Fabrication time for one probe, reduced by build-speed multipliers. */
export function buildTimeMs(buildSpeed: number): number {
  return BUILD_TIME_BASE_MS / buildSpeed;
}

/**
 * Prestige shards from lifetime minerals: `floor(log10(lifetime))`.
 * Uses decimal.js above 1e15 so it stays honest at any scale.
 */
export function shardsFromLifetime(lifetimeMinerals: number): number {
  if (lifetimeMinerals <= 0) return 0;
  if (lifetimeMinerals < 1e15) return Math.max(0, Math.floor(Math.log10(lifetimeMinerals)));
  return Math.max(0, new Decimal(lifetimeMinerals).log().floor().toNumber());
}

/** Fold every persistent source into one multiplier bundle. */
export function computeMultipliers(save: SaveShape): Multipliers {
  const mult: Multipliers = {
    extraction: { minerals: 1, volatiles: 1, data: 1 },
    travelSpeed: 1,
    fuelEfficiency: 1,
    buildSpeed: 1,
    hazardResist: 0,
    probeCostDiscount: 0,
    global: 1,
    shardMult: Math.pow(1.5, save.shards),
    autoAssign: false,
  };

  for (const uid of UPGRADE_ORDER) {
    if (!save.upgrades[uid]) continue;
    const u = UPGRADES[uid];
    applyEffect(mult, u.effect);
  }

  for (const r of RESEARCH) {
    if (!save.research[r.id]) continue;
    applyEffect(mult, r.effect);
  }

  for (const mid of save.mutations) {
    const m = MUTATIONS[mid];
    if (!m) continue;
    if (m.effect.kind === 'probeCostDiscount') {
      mult.probeCostDiscount = Math.min(0.9, mult.probeCostDiscount + m.effect.value);
    } else if (m.effect.kind !== 'startProbes') {
      applyEffect(mult, m.effect);
    }
  }

  for (const mod of save.activeModifiers) {
    if (mod.kind === 'travelSpeed') mult.travelSpeed *= mod.value;
    else if (mod.kind === 'buildSpeed') mult.buildSpeed *= mod.value;
    else if (mod.kind === 'extraction' && mod.target) {
      mult.extraction[mod.target] *= mod.value;
    }
  }

  return mult;
}

function applyEffect(
  mult: Multipliers,
  effect:
    | { kind: 'extractionMultiplier'; target: ResourceKey; value: number }
    | { kind: 'travelSpeed'; value: number }
    | { kind: 'fuelEfficiency'; value: number }
    | { kind: 'buildSpeed'; value: number }
    | { kind: 'hazardResist'; value: number }
    | { kind: 'globalExtraction'; value: number }
    | { kind: 'unlockAutoAssign' },
): void {
  switch (effect.kind) {
    case 'extractionMultiplier':
      mult.extraction[effect.target] *= effect.value;
      break;
    case 'travelSpeed':
      mult.travelSpeed *= effect.value;
      break;
    case 'fuelEfficiency':
      mult.fuelEfficiency *= effect.value;
      break;
    case 'buildSpeed':
      mult.buildSpeed *= effect.value;
      break;
    case 'hazardResist':
      mult.hazardResist = Math.min(0.8, mult.hazardResist + effect.value);
      break;
    case 'globalExtraction':
      mult.global *= effect.value;
      break;
    case 'unlockAutoAssign':
      mult.autoAssign = true;
      break;
  }
}

/** Preview what a diaspora reset would yield without committing. */
export function diasporaPreview(save: SaveShape): {
  newShards: number;
  totalShards: number;
  nextMult: number;
  ready: boolean;
} {
  const gained = shardsFromLifetime(save.lifetime.minerals);
  const total = save.shards + gained;
  return {
    newShards: gained,
    totalShards: total,
    nextMult: Math.pow(1.5, total),
    ready: save.lifetime.minerals >= DIASPORA_THRESHOLD,
  };
}

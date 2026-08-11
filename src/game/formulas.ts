// Progenitor — math layer. All curves and multipliers live here so the
// simulation (engine) and UI (hooks) share one source of truth.

import Decimal from 'decimal.js';
import { MUTATIONS, RESEARCH, UPGRADES, UPGRADE_ORDER } from './content';
import type {
  BodyDef,
  BodyType,
  GameSnapshot,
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
/** Hazard below this is a soft tax only. Above it, each working probe has a
 *  per-second chance of being lost in the field. */
export const HAZARD_SURVIVAL_THRESHOLD = 0.4;
/** Per-probe per-second death probability at 1.0 hazard, scaled by
 *  (hazard - threshold). 0.001 × 0.1 (excess at hazard 0.5) × 100 probes
 *  ≈ 1 probe every ~100s, which matches the "couple of minutes" sketch. */
export const HAZARD_SURVIVAL_COEFF = 0.001;
/** Fraction of distance-fuel refunded when a batch departs an atmospheric
 *  body (gas or ice). Keeps volatile-rich bodies as self-fueling hubs. */
export const SKIM_FACTOR = 0.1;
/** Bodies whose atmosphere can be skimmed for fuel on transit out. */
export const SKIM_BODY_TYPES: readonly BodyType[] = ['gas', 'ice'];
/** Volatiles stored at the Foundry before overflow. Upgradeable. */
export const DEFAULT_VOLATILE_CAP = 5_000;
/** Volatiles per batch delivered by the refinery. Conversion rate is fixed
 *  at 10 minerals per 1 volatile, but delivery is throttled so the player
 *  can't dump all minerals into one instant burst. */
export const REFINE_BATCH_MS = 2_000;
export const REFINE_RATIO = 10; // minerals per volatile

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

/** Per-probe per-second survival probability on a body. 1.0 below the
 *  threshold (no loss), drops linearly with hazard above it. Hazard
 *  resistance research directly reduces the death probability.
 *
 *  At hazard=0.5, resist=0: survive=0.9999 (≈1 loss per 100s per 100 probes).
 *  At hazard=0.5, resist=0.5: survive=0.99995 (resistance halves the rate).
 */
export function probeSurvivalChance(hazard: number, resist: number): number {
  const excess = Math.max(0, hazard - HAZARD_SURVIVAL_THRESHOLD);
  return 1 - excess * HAZARD_SURVIVAL_COEFF * (1 - Math.min(1, resist));
}

/**
 * Roll how many of `working` probes survive `dtSeconds` on a body with the
 * given hazard and resistance. Uses the survival curve above and an
 * injectable RNG so tests can pin the roll. Discrete losses are drawn with
 * a deterministic floor + fractional check; `lost` is always `>= 0` and
 * `<= working`.
 */
export function applyProbeSurvival(
  working: number,
  hazard: number,
  resist: number,
  dtSeconds: number,
  rng: () => number = Math.random,
): { survived: number; lost: number } {
  if (working <= 0 || dtSeconds <= 0) return { survived: working, lost: 0 };
  const chance = probeSurvivalChance(hazard, resist);
  // P(any death for a given probe over dt) ≈ 1 - chance^dt
  const pDeath = Math.max(0, Math.min(1, 1 - Math.pow(chance, dtSeconds)));
  const expected = working * pDeath;
  let lost = Math.floor(expected);
  if (rng() < expected - lost) lost += 1;
  lost = Math.min(working, lost);
  return { survived: working - lost, lost };
}

/** Expected probes lost per minute, useful for UI warnings. */
export function probeLossPerMinute(
  working: number,
  hazard: number,
  resist: number,
): number {
  if (working <= 0) return 0;
  const chance = probeSurvivalChance(hazard, resist);
  const pDeathPerSec = 1 - chance;
  return working * pDeathPerSec * 60;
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
export function computeMultipliers(save: GameSnapshot): Multipliers {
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
    unlockRefinery: false,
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
    | { kind: 'unlockAutoAssign' }
    | { kind: 'unlockRefinery' }
    | { kind: 'volatileCap'; value: number },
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
    case 'unlockRefinery':
      mult.unlockRefinery = true;
      break;
    case 'volatileCap':
      // Volatile cap is stored on the save (not as a multiplier); the
      // store's buyUpgrade action reads this and writes save.volatileCap.
      // applyEffect is a no-op here so computeMultipliers stays pure.
      break;
  }
}

/** Preview what a diaspora reset would yield without committing. */
export function diasporaPreview(save: GameSnapshot): {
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

/** Effective volatile depot cap. Defaults to 5,000 for v1 saves predating
 *  the fuel-economy rework. */
export function volatileCap(save: SaveShape): number {
  return save.volatileCap ?? DEFAULT_VOLATILE_CAP;
}

/** Add volatiles to a save, capped by the depot. Returns the amount
 *  actually added (post-cap) so callers can credit lifetime accordingly. */
export function addVolatilesCapped(save: SaveShape, amount: number): number {
  if (amount <= 0) return 0;
  const cap = volatileCap(save);
  const room = Math.max(0, cap - save.resources.volatiles);
  const actual = Math.min(amount, room);
  if (actual > 0) {
    save.resources.volatiles += actual;
    save.lifetime.volatiles += actual;
  }
  return actual;
}

/** Skim rebate for a batch of `count` probes traveling `dist` from a body
 *  whose type is in SKIM_BODY_TYPES. Returns 0 for ineligible bodies. */
export function skimRebate(body: BodyDef | null | undefined, dist: number, count: number): number {
  if (!body || !SKIM_BODY_TYPES.includes(body.type)) return 0;
  if (count <= 0 || dist <= 0) return 0;
  return dist * FUEL_PER_PX * count * SKIM_FACTOR;
}

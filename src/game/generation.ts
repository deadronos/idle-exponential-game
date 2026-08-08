// Procedural star-system generation. Deterministic given (seed, run), so a
// save stores just the seed plus per-body consumed amounts.

import { mulberry32, pick, range, int, chance, type Rng } from './rng';
import type {
  BodyDef,
  BodyModifierId,
  BodyType,
  ResourceKey,
  StarType,
  SystemDef,
} from './types';

export const HOME_ORBIT_RADIUS = 140;
export const BODY_COUNT = 9;
export const RESERVE_SCALE_PER_RUN = 0.35;
export const MODIFIER_CHANCE = 0.55;

export const STAR_TYPES: Record<
  StarType,
  { color: string; factors: Partial<Record<ResourceKey, number>> }
> = {
  yellow: { color: '#fde68a', factors: {} },
  red: { color: '#f87171', factors: { volatiles: 1.2 } },
  blue: { color: '#93c5fd', factors: { minerals: 1.2 } },
  white: { color: '#e5e7eb', factors: { data: 1.2 } },
};

export const BODY_TYPE_META: Record<
  BodyType,
  { color: string; size: number; weight: number }
> = {
  rocky: { color: '#c08457', size: 14, weight: 0.3 },
  ice: { color: '#7dd3fc', size: 13, weight: 0.22 },
  gas: { color: '#a78bfa', size: 22, weight: 0.18 },
  asteroid: { color: '#9ca3af', size: 9, weight: 0.16 },
  exotic: { color: '#fbbf24', size: 12, weight: 0.09 },
  derelict: { color: '#f87171', size: 12, weight: 0.05 },
};

export const BODY_MODIFIERS: Record<
  BodyModifierId,
  { name: string; factors: Partial<Record<ResourceKey, number>>; hazardDelta: number }
> = {
  richVeins: { name: 'Rich Veins', factors: { minerals: 2 }, hazardDelta: 0.1 },
  ammoniaFog: { name: 'Ammonia Fog', factors: { volatiles: 1.8 }, hazardDelta: 0.15 },
  micrometeorSwarm: { name: 'Micrometeor Swarm', factors: { minerals: 1.4 }, hazardDelta: 0.25 },
  ancientWreckage: { name: 'Ancient Wreckage', factors: { data: 3 }, hazardDelta: 0.05 },
  quietCore: { name: 'Quiet Core', factors: { minerals: 1.5, volatiles: 0.7 }, hazardDelta: 0 },
  crystallineShell: { name: 'Crystalline Shell', factors: { data: 1.5, minerals: 1.3 }, hazardDelta: 0 },
  turbulentAtmosphere: { name: 'Turbulent Atmosphere', factors: { volatiles: 1.6 }, hazardDelta: 0.2 },
  deepCrust: { name: 'Deep Crust', factors: { minerals: 1.8 }, hazardDelta: 0.1 },
};

export const BODY_MODIFIER_IDS = Object.keys(BODY_MODIFIERS) as BodyModifierId[];

const STAR_NAME_A = ['Hel', 'Kor', 'Ael', 'Xan', 'Tau', 'Ves', 'Orin', 'Sed'];
const STAR_NAME_B = ['ion', 'ath', 'ara', 'orin', 'elios', 'andra', 'axis', 'ulus'];
const NAME_SYLLABLES = [
  'Vor', 'Kael', 'Nyx', 'Oph', 'Ter', 'Quel', 'Zor', 'Eli', 'Marr', 'Axi',
  'Bren', 'Thal', 'Cy', 'Sal', 'Uth', 'Dra', 'Nim', 'Oss', 'Ika', 'Ryn',
];

const RESERVE_BASE: Record<BodyType, Record<ResourceKey, [number, number]>> = {
  rocky: { minerals: [8000, 20000], volatiles: [200, 800], data: [50, 200] },
  ice: { minerals: [500, 2000], volatiles: [8000, 20000], data: [100, 300] },
  gas: { minerals: [100, 500], volatiles: [20000, 50000], data: [200, 600] },
  asteroid: { minerals: [3000, 9000], volatiles: [300, 1000], data: [30, 120] },
  exotic: { minerals: [1000, 4000], volatiles: [1000, 4000], data: [2000, 6000] },
  derelict: { minerals: [200, 1000], volatiles: [200, 800], data: [8000, 20000] },
};

const FACTOR_BASE: Record<BodyType, Record<ResourceKey, number>> = {
  rocky: { minerals: 1.2, volatiles: 0.25, data: 0.2 },
  ice: { minerals: 0.25, volatiles: 1.2, data: 0.3 },
  gas: { minerals: 0.1, volatiles: 1.6, data: 0.4 },
  asteroid: { minerals: 1.0, volatiles: 0.3, data: 0.15 },
  exotic: { minerals: 0.5, volatiles: 0.5, data: 1.8 },
  derelict: { minerals: 0.15, volatiles: 0.15, data: 2.2 },
};

const BASE_HAZARD: Record<BodyType, number> = {
  rocky: 0.15,
  ice: 0.1,
  gas: 0.3,
  asteroid: 0.2,
  exotic: 0.4,
  derelict: 0.5,
};

const RESOURCES: ResourceKey[] = ['minerals', 'volatiles', 'data'];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function weightedType(rng: Rng): BodyType {
  const entries = (Object.keys(BODY_TYPE_META) as BodyType[]).map((t) => ({
    t,
    w: BODY_TYPE_META[t].weight,
  }));
  const total = entries.reduce((s, e) => s + e.w, 0);
  let roll = rng() * total;
  for (const e of entries) {
    roll -= e.w;
    if (roll <= 0) return e.t;
  }
  return entries[entries.length - 1].t;
}

function bodyName(rng: Rng, type: BodyType): string {
  const base = pick(rng, NAME_SYLLABLES) + pick(rng, NAME_SYLLABLES);
  const suffix =
    type === 'derelict' ? ' Wreck' : type === 'asteroid' ? ' Cluster' : '';
  return `${base}${suffix}-${int(rng, 1, 99)}`;
}

/**
 * Build the star system for a run. The same (seed, run) always yields the
 * same system; later runs scale reserve sizes up to keep pace with shards.
 */
export function generateSystem(seed: number, run: number): SystemDef {
  const rng = mulberry32(seed);
  const starType = pick(rng, Object.keys(STAR_TYPES) as StarType[]);
  const star = {
    name: `${pick(rng, STAR_NAME_A)}${pick(rng, STAR_NAME_B)}`,
    type: starType,
    color: STAR_TYPES[starType].color,
  };
  const starFactors = STAR_TYPES[starType].factors;

  // Roll types, then guarantee the early game has minerals and volatiles.
  const types: BodyType[] = Array.from({ length: BODY_COUNT }, () => weightedType(rng));
  if (!types.includes('rocky')) types[0] = 'rocky';
  if (!types.includes('ice')) {
    const idx = types[1] === 'rocky' ? 2 : 1;
    types[idx] = 'ice';
  }

  const scale = 1 + run * RESERVE_SCALE_PER_RUN;
  const bodies: BodyDef[] = types.map((type, i) => {
    const base = RESERVE_BASE[type];
    const reserves = {} as Record<ResourceKey, number>;
    const factors = {} as Record<ResourceKey, number>;
    for (const res of RESOURCES) {
      reserves[res] = Math.round(range(rng, base[res][0], base[res][1]) * scale);
      factors[res] = clamp(FACTOR_BASE[type][res] * (starFactors[res] ?? 1), 0.1, 4);
    }

    let hazard = BASE_HAZARD[type];
    let modifier: BodyModifierId | null = null;
    if (chance(rng, MODIFIER_CHANCE)) {
      modifier = pick(rng, BODY_MODIFIER_IDS);
      const m = BODY_MODIFIERS[modifier];
      for (const res of RESOURCES) {
        if (m.factors[res] !== undefined) factors[res] = clamp(factors[res] * (m.factors[res] as number), 0.1, 4);
      }
      hazard = clamp(hazard + m.hazardDelta, 0, 0.85);
    }

    return {
      id: `b${i + 1}`,
      name: bodyName(rng, type),
      type,
      orbitRadius: 180 + (i * 300) / (BODY_COUNT - 1) + range(rng, -12, 12),
      orbitAngle: (i * 2.399963229 + range(rng, -0.2, 0.2)) % (Math.PI * 2),
      size: BODY_TYPE_META[type].size,
      color: BODY_TYPE_META[type].color,
      reserves,
      factors,
      hazard,
      modifier,
    };
  });

  bodies.sort((a, b) => a.orbitRadius - b.orbitRadius);

  // Onboarding guard: the nearest body should be a decent mineral source so
  // the first launch is productive. Swap it with the richest mineral body.
  if (bodies[0].factors.minerals < 0.8) {
    const richestIndex = bodies.reduce(
      (best, b, i) => (b.factors.minerals > bodies[best].factors.minerals ? i : best),
      0,
    );
    if (richestIndex !== 0) {
      const tmp = bodies[0];
      bodies[0] = bodies[richestIndex];
      bodies[richestIndex] = tmp;
    }
  }

  const home: BodyDef = {
    id: 'home',
    name: 'Foundry-01',
    type: 'asteroid',
    orbitRadius: HOME_ORBIT_RADIUS,
    orbitAngle: 0,
    size: 12,
    color: '#34d399',
    reserves: { minerals: 0, volatiles: 0, data: 0 },
    factors: { minerals: 0, volatiles: 0, data: 0 },
    hazard: 0,
    modifier: null,
  };

  return { seed, run, star, home, bodies };
}

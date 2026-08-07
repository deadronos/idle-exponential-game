import type { PlanetDef, PlanetId } from './types';

/**
 * Colonizable planets. Each one is gated by total Quanta and applies a
 * production / cost multiplier that compounds with everything else.
 * `home` is the starting planet and cannot be re-purchased.
 */
export const PLANETS: Record<PlanetId, PlanetDef> = {
  home: {
    id: 'home',
    name: 'Helios Prime',
    description: 'A friendly yellow dwarf. Good for first contact.',
    cost: 0,
    productionMultiplier: {},
    costMultiplier: 1,
    palette: {
      ground: '#1b2440',
      sky: '#0a0f1f',
      accent: '#7df9ff',
    },
  },
  volcanic: {
    id: 'volcanic',
    name: 'Vulcanar-7',
    description: 'Volcanic. Abundant geothermal Energy — but building costs +20%.',
    cost: 1e12,
    productionMultiplier: { energy: 1.2 },
    costMultiplier: 1.2,
    palette: {
      ground: '#2a1208',
      sky: '#0a0608',
      accent: '#ff6b35',
    },
  },
  crystal: {
    id: 'crystal',
    name: 'Resonant Crystallis',
    description: 'Quartz lattice amplifies Quanta synthesis by 30%.',
    cost: 1e15,
    productionMultiplier: { quanta: 1.3 },
    costMultiplier: 1,
    palette: {
      ground: '#0a1f2a',
      sky: '#040a14',
      accent: '#b388ff',
    },
  },
};

export const PLANET_ORDER: PlanetId[] = ['home', 'volcanic', 'crystal'];

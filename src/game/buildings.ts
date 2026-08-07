import type { BuildingDef, BuildingId } from './types';

/**
 * Building catalogue.
 * Production is per building per second; total = baseProduction * count * globalMult.
 * Costs scale exponentially: cost = baseCost * growth^owned.
 */
export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  miner: {
    id: 'miner',
    name: 'Quantum Miner',
    description: 'Excavates Quanta from local spacetime foam.',
    baseProduction: { quanta: 1 },
    baseCost: 10,
    growth: 1.15,
    color: '#7df9ff',
    shape: 'cube',
  },
  reactor: {
    id: 'reactor',
    name: 'Fusion Reactor',
    description: 'Converts Matter into Energy at a 1:4 ratio.',
    baseProduction: { energy: 4 },
    baseCost: 60,
    growth: 1.15,
    color: '#fbbf24',
    shape: 'cylinder',
  },
  fabricator: {
    id: 'fabricator',
    name: 'Matter Fabricator',
    description: 'Synthesizes Matter from Quanta and Energy.',
    baseProduction: { matter: 0.5 },
    baseCost: 250,
    growth: 1.15,
    color: '#c084fc',
    shape: 'sphere',
  },
  dysonNode: {
    id: 'dysonNode',
    name: 'Dyson Node',
    description: 'Harnesses stellar output — produces all three resources.',
    baseProduction: { quanta: 8, energy: 2, matter: 1 },
    baseCost: 5000,
    growth: 1.17,
    color: '#4ade80',
    shape: 'tower',
  },
};

export const BUILDING_ORDER: BuildingId[] = ['miner', 'reactor', 'fabricator', 'dysonNode'];

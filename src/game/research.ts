import type { ResearchDef, ResearchBranch } from './types';

/**
 * Research tree. Each entry has a cost, prerequisites, and a typed effect.
 * Effects are merged in formulas.ts to compute the active multipliers.
 *
 * Per spec we implement the Automation branch fully; Physics and Exotics
 * have a couple of stub nodes so the UI is wired but those branches stay
 * cheap-to-balance later.
 */

const automation: ResearchDef[] = [
  {
    id: 'auto.logistics',
    branch: 'automation',
    tier: 1,
    name: 'Automated Logistics',
    description: 'Conveyor Logic v1 — +25% Miner output.',
    cost: 500,
    requires: [],
    effect: { kind: 'buildingMultiplier', target: 'miner', value: 1.25 },
  },
  {
    id: 'auto.conveyor',
    branch: 'automation',
    tier: 2,
    name: 'Conveyor Logic II',
    description: 'Belt speedup — +25% output for all buildings.',
    cost: 5_000,
    requires: ['auto.logistics'],
    effect: { kind: 'globalProduction', value: 1.25 },
  },
  {
    id: 'auto.repair',
    branch: 'automation',
    tier: 3,
    name: 'Self-Repair Nanites',
    description: 'Buildings cost 10% less (compounds with future discounts).',
    cost: 50_000,
    requires: ['auto.conveyor'],
    effect: { kind: 'costDiscount', value: 0.1 },
  },
  {
    id: 'auto.ai',
    branch: 'automation',
    tier: 4,
    name: 'Predictive AI',
    description: 'Forecasts demand surges — +50% all production.',
    cost: 500_000,
    requires: ['auto.repair'],
    effect: { kind: 'globalProduction', value: 1.5 },
  },
  {
    id: 'auto.duplication',
    branch: 'automation',
    tier: 5,
    name: 'Quantum Duplication',
    description: 'Each Miner produces 2x as much. "Schrödinger approves."',
    cost: 5_000_000,
    requires: ['auto.ai'],
    effect: { kind: 'doubleMiner' },
  },
];

const physics: ResearchDef[] = [
  {
    id: 'phys.relativity',
    branch: 'physics',
    tier: 1,
    name: 'Relativistic Coupling',
    description: '+10% Energy from all sources.',
    cost: 2_000,
    requires: [],
    effect: { kind: 'resourceMultiplier', target: 'energy', value: 1.1 },
  },
  {
    id: 'phys.wave',
    branch: 'physics',
    tier: 2,
    name: 'Wavefunction Collapse',
    description: '+25% Matter. (Stub — extend later.)',
    cost: 25_000,
    requires: ['phys.relativity'],
    effect: { kind: 'resourceMultiplier', target: 'matter', value: 1.25 },
  },
];

const exotics: ResearchDef[] = [
  {
    id: 'exo.darkmatter',
    branch: 'exotics',
    tier: 1,
    name: 'Dark Matter Tapping',
    description: '+10% Quanta. (Stub.)',
    cost: 10_000,
    requires: [],
    effect: { kind: 'resourceMultiplier', target: 'quanta', value: 1.1 },
  },
  {
    id: 'exo.wormhole',
    branch: 'exotics',
    tier: 2,
    name: 'Wormhole Logistics',
    description: '+20% Quanta. (Stub.)',
    cost: 200_000,
    requires: ['exo.darkmatter'],
    effect: { kind: 'resourceMultiplier', target: 'quanta', value: 1.2 },
  },
];

export const RESEARCH: ResearchDef[] = [...automation, ...physics, ...exotics];

export const RESEARCH_BY_BRANCH: Record<ResearchBranch, ResearchDef[]> = {
  automation,
  physics,
  exotics,
};

import type { UpgradeDef, UpgradeId } from './types';

/**
 * One-shot upgrades. Each is bought once with Quanta and applies a permanent
 * multiplier. We keep these flat (not in a tree) so the early game has a clear
 * progression path. The Research tree covers the deeper exponential scaling.
 */
export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  quantumEfficiency: {
    id: 'quantumEfficiency',
    name: 'Quantum Efficiency I',
    description: '+50% Miner output. "Better drills, same hole."',
    cost: 100,
    buildingMultiplier: { miner: 1.5 },
  },
  reactorOverclock: {
    id: 'reactorOverclock',
    name: 'Reactor Overclock',
    description: '+50% Reactor output. May void warranty.',
    cost: 1_000,
    buildingMultiplier: { reactor: 1.5 },
  },
  matterSynthesis: {
    id: 'matterSynthesis',
    name: 'Matter Synthesis',
    description: '+50% Fabricator output. Molecular origami.',
    cost: 5_000,
    buildingMultiplier: { fabricator: 1.5 },
  },
  dysonResonance: {
    id: 'dysonResonance',
    name: 'Dyson Resonance',
    description: '+50% Dyson Node output. The star sings along.',
    cost: 50_000,
    buildingMultiplier: { dysonNode: 1.5 },
  },
  powerGrid: {
    id: 'powerGrid',
    name: 'Power Grid',
    description: '+25% Energy production across all sources.',
    cost: 10_000,
    resourceMultiplier: { energy: 1.25 },
  },
};

export const UPGRADE_ORDER: UpgradeId[] = [
  'quantumEfficiency',
  'reactorOverclock',
  'powerGrid',
  'matterSynthesis',
  'dysonResonance',
];

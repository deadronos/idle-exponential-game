// Quantum Foundry — type definitions
// All game state is plain JSON-serializable so we can persist via Zustand persist.

export type ResourceKey = 'quanta' | 'energy' | 'matter';

export interface Resources {
  quanta: number;
  energy: number;
  matter: number;
}

/** Tracks lifetime production for prestige math. */
export interface Lifetime {
  quanta: number;
  energy: number;
  matter: number;
}

export type BuildingId = 'miner' | 'reactor' | 'fabricator' | 'dysonNode';
export type BuildingKind = BuildingId;

export interface BuildingDef {
  id: BuildingId;
  name: string;
  description: string;
  /** Per-building base production per second. */
  baseProduction: Partial<Resources>;
  /** Base cost in Quanta for the first unit. */
  baseCost: number;
  /** Cost growth per unit owned. Default 1.15 (15% more expensive each purchase). */
  growth: number;
  /** Visual hint for the R3F scene. */
  color: string;
  /** Visual category for instanced rendering. */
  shape: 'cube' | 'cylinder' | 'sphere' | 'tower';
}

export interface BuildingState {
  owned: number;
  /** Total ever built (used to derive some upgrade gating). */
  lifetime: number;
}

export type UpgradeId =
  | 'quantumEfficiency'
  | 'reactorOverclock'
  | 'matterSynthesis'
  | 'dysonResonance'
  | 'powerGrid';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  description: string;
  /** Quanta cost to purchase (one-shot). */
  cost: number;
  /** Multiplier applied to a specific building's baseProduction. 1.5 = +50%. */
  buildingMultiplier?: Partial<Record<BuildingId, number>>;
  /** Global multiplier on a resource's production. */
  resourceMultiplier?: Partial<Record<ResourceKey, number>>;
}

export type ResearchBranch = 'automation' | 'physics' | 'exotics';

export interface ResearchDef {
  id: string;
  branch: ResearchBranch;
  tier: number;
  name: string;
  description: string;
  /** Cost in Quanta. */
  cost: number;
  /** Prerequisite research ids (must all be purchased). */
  requires: string[];
  /** Effect of purchasing. */
  effect: ResearchEffect;
}

export type ResearchEffect =
  | { kind: 'buildingMultiplier'; target: BuildingId; value: number }
  | { kind: 'resourceMultiplier'; target: ResourceKey; value: number }
  | { kind: 'globalProduction'; value: number }
  | { kind: 'costDiscount'; value: number }
  | { kind: 'doubleMiner' };

export interface ResearchState {
  purchased: Record<string, true>;
}

export type PlanetId = 'home' | 'volcanic' | 'crystal';

export interface PlanetDef {
  id: PlanetId;
  name: string;
  description: string;
  /** Cost in Quanta to colonize. 0 = starting planet. */
  cost: number;
  /** Per-resource production multiplier. */
  productionMultiplier: Partial<Record<ResourceKey, number>>;
  /** Per-building cost multiplier (higher = more expensive). */
  costMultiplier: number;
  /** Visual palette for the R3F scene. */
  palette: {
    ground: string;
    sky: string;
    accent: string;
  };
}

export interface PlanetState {
  colonized: Record<PlanetId, true | undefined>;
  active: PlanetId;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  born: number;
}

/** Aggregate multipliers derived from upgrades / research / shards / planet. */
export interface Multipliers {
  building: Record<BuildingId, number>;
  resource: Record<ResourceKey, number>;
  costDiscount: number; // 0..1, 0.1 = 10% off
  global: number; // applied to all production
  shardMult: number; // 1.5^shards
  offlineCapMs: number; // 24h
  /** Quantum Duplication flag — Miner doubles on top of everything. */
  duplication: boolean;
}

export const SAVE_VERSION = 4;

export interface SaveShape {
  version: number;
  resources: Resources;
  lifetime: Lifetime;
  buildings: Record<BuildingId, BuildingState>;
  upgrades: Record<UpgradeId, true | undefined>;
  research: ResearchState;
  planets: PlanetState;
  shards: number;
  lastTick: number;
  lastSave: number;
  /** Lightweight stats for the StatsPanel. */
  stats: {
    manualClicks: number;
    totalPurchased: number;
    startedAt: number;
  };
}

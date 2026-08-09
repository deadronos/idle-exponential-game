// Progenitor — content catalogues (upgrades, research, mutations, events).
// Pure data: the multiplier math lives in formulas.ts.

import type {
  EventDef,
  MutationDef,
  MutationId,
  ResearchDef,
  UpgradeDef,
  UpgradeId,
} from './types';

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  probeChassis: {
    id: 'probeChassis',
    name: 'Probe Chassis I',
    description: '+50% mineral extraction. Sturdier frame, bigger scoop.',
    cost: { minerals: 250, volatiles: 50 },
    effect: { kind: 'extractionMultiplier', target: 'minerals', value: 1.5 },
  },
  ionDrive: {
    id: 'ionDrive',
    name: 'Ion Drive',
    description: '+40% travel speed. The swarm gets where it is going sooner.',
    cost: { minerals: 500, volatiles: 250 },
    effect: { kind: 'travelSpeed', value: 1.4 },
  },
  deepVeins: {
    id: 'deepVeins',
    name: 'Deep Veins',
    description: '+50% volatile extraction. The cold layers are richest.',
    cost: { minerals: 1200, volatiles: 400 },
    effect: { kind: 'extractionMultiplier', target: 'volatiles', value: 1.5 },
  },
  fusionCell: {
    id: 'fusionCell',
    name: 'Fusion Cell',
    description: '-25% travel fuel consumption. More distance per drop.',
    cost: { minerals: 2000, volatiles: 900, data: 50 },
    effect: { kind: 'fuelEfficiency', value: 0.75 },
  },
  assemblyLine: {
    id: 'assemblyLine',
    name: 'Assembly Line',
    description: '+25% fabrication speed. The Foundry hums.',
    cost: { minerals: 3500, volatiles: 1500, data: 150 },
    effect: { kind: 'buildSpeed', value: 1.25 },
  },
  fuelDepotMk2: {
    id: 'fuelDepotMk2',
    name: 'Fuel Depot Mk II',
    description: 'Raise the volatile storage cap to 100,000. The swarm stockpiles.',
    cost: { minerals: 30000, volatiles: 5000, data: 250 },
    effect: { kind: 'volatileCap', value: 100_000 },
  },
};

export const UPGRADE_ORDER: UpgradeId[] = [
  'probeChassis',
  'ionDrive',
  'deepVeins',
  'fusionCell',
  'assemblyLine',
  'fuelDepotMk2',
];

const metallurgy: ResearchDef[] = [
  {
    id: 'met.refined',
    branch: 'metallurgy',
    tier: 1,
    name: 'Refined Extraction',
    description: '+25% mineral extraction. Purer mass, faster yields.',
    cost: { minerals: 2000 },
    requires: [],
    effect: { kind: 'extractionMultiplier', target: 'minerals', value: 1.25 },
  },
  {
    id: 'met.volatile',
    branch: 'metallurgy',
    tier: 2,
    name: 'Cryo-Harvesting',
    description: '+25% volatile extraction. Ice does not stand a chance.',
    cost: { minerals: 8000, volatiles: 2000 },
    requires: ['met.refined'],
    effect: { kind: 'extractionMultiplier', target: 'volatiles', value: 1.25 },
  },
  {
    id: 'met.data',
    branch: 'metallurgy',
    tier: 2,
    name: 'Heuristic Decoders',
    description: '+25% data extraction. Old wrecks remember more.',
    cost: { minerals: 6000, data: 500 },
    requires: ['met.refined'],
    effect: { kind: 'extractionMultiplier', target: 'data', value: 1.25 },
  },
  {
    id: 'met.superlattice',
    branch: 'metallurgy',
    tier: 3,
    name: 'Superlattice Alloys',
    description: '+25% mineral extraction. Structure at the atomic scale.',
    cost: { minerals: 30000, volatiles: 6000 },
    requires: ['met.volatile', 'met.data'],
    effect: { kind: 'extractionMultiplier', target: 'minerals', value: 1.25 },
  },
  {
    id: 'met.refinery',
    branch: 'metallurgy',
    tier: 3,
    name: 'Mineral Refinery',
    description: 'Unlock the refinery: convert 10 minerals into 1 volatile. Slow, expensive, always available.',
    cost: { minerals: 50000, volatiles: 10000, data: 500 },
    requires: ['met.superlattice'],
    effect: { kind: 'unlockRefinery' },
  },
];

const propulsion: ResearchDef[] = [
  {
    id: 'pro.thrusters',
    branch: 'propulsion',
    tier: 1,
    name: 'Reaction Thrusters',
    description: '+40% travel speed. Burn harder, arrive sooner.',
    cost: { minerals: 2500, volatiles: 800 },
    requires: [],
    effect: { kind: 'travelSpeed', value: 1.4 },
  },
  {
    id: 'pro.torch',
    branch: 'propulsion',
    tier: 2,
    name: 'Fusion Torch',
    description: '+40% travel speed. A star in every hull.',
    cost: { minerals: 12000, volatiles: 4000 },
    requires: ['pro.thrusters'],
    effect: { kind: 'travelSpeed', value: 1.4 },
  },
  {
    id: 'pro.fuel',
    branch: 'propulsion',
    tier: 2,
    name: 'Sublight Injectors',
    description: '-25% travel fuel consumption.',
    cost: { minerals: 8000, volatiles: 3000 },
    requires: ['pro.thrusters'],
    effect: { kind: 'fuelEfficiency', value: 0.75 },
  },
  {
    id: 'pro.warp',
    branch: 'propulsion',
    tier: 3,
    name: 'Warp Injection',
    description: '+40% travel speed. The long haul gets short.',
    cost: { minerals: 50000, volatiles: 15000, data: 1000 },
    requires: ['pro.torch', 'pro.fuel'],
    effect: { kind: 'travelSpeed', value: 1.4 },
  },
];

const automation: ResearchDef[] = [
  {
    id: 'auto.nanites',
    branch: 'automation',
    tier: 1,
    name: 'Assembly Nanites',
    description: '+25% fabrication speed.',
    cost: { minerals: 3000 },
    requires: [],
    effect: { kind: 'buildSpeed', value: 1.25 },
  },
  {
    id: 'auto.ai',
    branch: 'automation',
    tier: 2,
    name: 'Replication AI',
    description: '+50% fabrication speed. Copies direct copies.',
    cost: { minerals: 15000, data: 1000 },
    requires: ['auto.nanites'],
    effect: { kind: 'buildSpeed', value: 1.5 },
  },
  {
    id: 'auto.coordination',
    branch: 'automation',
    tier: 2,
    name: 'Swarm Coordination',
    description: '+25% all extraction. The swarm thinks as one.',
    cost: { minerals: 20000, volatiles: 4000 },
    requires: ['auto.nanites'],
    effect: { kind: 'globalExtraction', value: 1.25 },
  },
  {
    id: 'auto.routing',
    branch: 'automation',
    tier: 3,
    name: 'Autonomous Routing',
    description: 'Unlocks auto-assign: idle probes route themselves to the richest work.',
    cost: { minerals: 80000, volatiles: 20000, data: 5000 },
    requires: ['auto.ai', 'auto.coordination'],
    effect: { kind: 'unlockAutoAssign' },
  },
];

export const RESEARCH: ResearchDef[] = [...metallurgy, ...propulsion, ...automation];

export const RESEARCH_BY_BRANCH: Record<string, ResearchDef[]> = {
  metallurgy,
  propulsion,
  automation,
};

export const MUTATIONS: Record<MutationId, MutationDef> = {
  mineralOverdrive: {
    id: 'mineralOverdrive',
    name: 'Mineral Overdrive',
    description: '+20% mineral extraction. Hungrier scoops.',
    effect: { kind: 'extractionMultiplier', target: 'minerals', value: 1.2 },
  },
  cheapReplication: {
    id: 'cheapReplication',
    name: 'Cheap Replication',
    description: '-15% probe construction cost.',
    effect: { kind: 'probeCostDiscount', value: 0.15 },
  },
  volatileHarvest: {
    id: 'volatileHarvest',
    name: 'Volatile Bloom',
    description: '+40% volatile extraction.',
    effect: { kind: 'extractionMultiplier', target: 'volatiles', value: 1.4 },
  },
  rapidAssembly: {
    id: 'rapidAssembly',
    name: 'Rapid Assembly',
    description: '+30% fabrication speed.',
    effect: { kind: 'buildSpeed', value: 1.3 },
  },
  seedSwarm: {
    id: 'seedSwarm',
    name: 'Seed Swarm',
    description: 'Each diaspora starts with +2 probes in the Foundry.',
    effect: { kind: 'startProbes', value: 2 },
  },
  fuelSippers: {
    id: 'fuelSippers',
    name: 'Fuel Sippers',
    description: '-25% travel fuel consumption.',
    effect: { kind: 'fuelEfficiency', value: 0.75 },
  },
  dataMinds: {
    id: 'dataMinds',
    name: 'Data Minds',
    description: '+50% data extraction.',
    effect: { kind: 'extractionMultiplier', target: 'data', value: 1.5 },
  },
  densePayload: {
    id: 'densePayload',
    name: 'Dense Payloads',
    description: '+25% travel speed.',
    effect: { kind: 'travelSpeed', value: 1.25 },
  },
};

export const MUTATION_IDS = Object.keys(MUTATIONS) as MutationId[];

export const EVENTS: EventDef[] = [
  {
    id: 'solarFlare',
    name: 'Solar Flare',
    description: 'The star lashes out. Travel speed -50% for 60s.',
    modifier: { kind: 'travelSpeed', value: 0.5, durationMs: 60_000 },
  },
  {
    id: 'meteorShower',
    name: 'Meteor Shower',
    description: 'Loose mass everywhere. Mineral extraction +50% for 60s.',
    modifier: { kind: 'extraction', target: 'minerals', value: 1.5, durationMs: 60_000 },
  },
  {
    id: 'derelictSignal',
    name: 'Derelict Signal',
    description: 'A ghost transmission yields a burst of data.',
    grant: { target: 'data', secondsOfRate: 60 },
  },
  {
    id: 'fuelCache',
    name: 'Fuel Cache',
    description: 'A drifting tanker gives a burst of volatiles.',
    grant: { target: 'volatiles', secondsOfRate: 60 },
  },
  {
    id: 'rogueAI',
    name: 'Rogue AI',
    description: 'A hijacked copy streamlines the Foundry. Build +50% for 60s.',
    modifier: { kind: 'buildSpeed', value: 1.5, durationMs: 60_000 },
  },
];

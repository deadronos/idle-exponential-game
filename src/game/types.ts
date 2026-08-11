// Progenitor — shared type definitions.
// All game state is plain JSON-serializable so it persists via Zustand.

export type ResourceKey = 'minerals' | 'volatiles' | 'data';
export type TaskKey = ResourceKey; // probes are assigned one of three tasks
export type StarType = 'yellow' | 'red' | 'blue' | 'white';
export type BodyType = 'rocky' | 'ice' | 'gas' | 'asteroid' | 'derelict' | 'exotic';

export type BodyModifierId =
  | 'richVeins'
  | 'ammoniaFog'
  | 'micrometeorSwarm'
  | 'ancientWreckage'
  | 'quietCore'
  | 'crystallineShell'
  | 'turbulentAtmosphere'
  | 'deepCrust';

export interface BodyDef {
  id: string;
  name: string;
  type: BodyType;
  orbitRadius: number;
  orbitAngle: number;
  size: number;
  color: string;
  /** Finite resource reserves. */
  reserves: Record<ResourceKey, number>;
  /** Extraction-rate factor per resource (0.1..4). */
  factors: Record<ResourceKey, number>;
  /** 0..1; penalizes extraction until hazard resistance is researched. */
  hazard: number;
  modifier: BodyModifierId | null;
}

export interface SystemDef {
  seed: number;
  run: number;
  star: { name: string; type: StarType; color: string };
  home: BodyDef;
  bodies: BodyDef[];
}

// --- Simulation state -------------------------------------------------------

export interface TransitBatch {
  id: number;
  from: string;
  to: string;
  task: TaskKey;
  count: number;
  etaMs: number;
  totalMs: number;
  /** Scout probes reveal the destination on arrival and are consumed (do not
   *  join the working pool, do not return). */
  scout?: boolean;
}

export interface BodyState {
  discovered: boolean;
  /** Amount already extracted from this body's reserves. */
  consumed: Record<ResourceKey, number>;
  /** Probes currently working at this body, per task. */
  working: Record<TaskKey, number>;
  /** Probe batches in transit to this body. */
  transits: TransitBatch[];
}

export interface BuildQueue {
  count: number;
  /** Milliseconds until the currently-fabricating probe completes. */
  etaMs: number;
}

export interface RefineQueue {
  /** Volatile units queued for delivery. Each delivered unit costs
   *  REFINE_RATIO minerals (paid up front when the batch is queued). */
  pending: number;
  /** Milliseconds until the next batch of volatiles is delivered. */
  etaMs: number;
}

// --- Progression content ----------------------------------------------------

export type UpgradeId =
  | 'probeChassis'
  | 'ionDrive'
  | 'deepVeins'
  | 'fusionCell'
  | 'assemblyLine'
  | 'fuelDepotMk2';

export type UpgradeEffect =
  | { kind: 'extractionMultiplier'; target: ResourceKey; value: number }
  | { kind: 'travelSpeed'; value: number }
  | { kind: 'fuelEfficiency'; value: number }
  | { kind: 'buildSpeed'; value: number }
  | { kind: 'volatileCap'; value: number };

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  description: string;
  cost: Partial<Record<ResourceKey, number>>;
  effect: UpgradeEffect;
}

export type ResearchBranch = 'metallurgy' | 'propulsion' | 'automation';

export type ResearchEffect =
  | { kind: 'extractionMultiplier'; target: ResourceKey; value: number }
  | { kind: 'travelSpeed'; value: number }
  | { kind: 'fuelEfficiency'; value: number }
  | { kind: 'buildSpeed'; value: number }
  | { kind: 'hazardResist'; value: number }
  | { kind: 'globalExtraction'; value: number }
  | { kind: 'unlockAutoAssign' }
  | { kind: 'unlockRefinery' };

export interface ResearchDef {
  id: string;
  branch: ResearchBranch;
  tier: number;
  name: string;
  description: string;
  cost: Partial<Record<ResourceKey, number>>;
  requires: string[];
  effect: ResearchEffect;
}

export type MutationId =
  | 'mineralOverdrive'
  | 'cheapReplication'
  | 'volatileHarvest'
  | 'rapidAssembly'
  | 'seedSwarm'
  | 'fuelSippers'
  | 'dataMinds'
  | 'densePayload';

export type MutationEffect =
  | { kind: 'extractionMultiplier'; target: ResourceKey; value: number }
  | { kind: 'probeCostDiscount'; value: number }
  | { kind: 'buildSpeed'; value: number }
  | { kind: 'startProbes'; value: number }
  | { kind: 'fuelEfficiency'; value: number }
  | { kind: 'travelSpeed'; value: number };

export interface MutationDef {
  id: MutationId;
  name: string;
  description: string;
  effect: MutationEffect;
}

export type EventId =
  | 'solarFlare'
  | 'meteorShower'
  | 'derelictSignal'
  | 'fuelCache'
  | 'rogueAI';

export type TimedModifierKind = 'travelSpeed' | 'extraction' | 'buildSpeed';

export interface EventDef {
  id: EventId;
  name: string;
  description: string;
  modifier?: { kind: TimedModifierKind; target?: ResourceKey; value: number; durationMs: number };
  /** One-shot resource grant, expressed as seconds of current rate. */
  grant?: { target: ResourceKey; secondsOfRate: number };
}

export interface ActiveModifier {
  id: EventId;
  kind: TimedModifierKind;
  target?: ResourceKey;
  value: number;
  expiresAt: number;
}

export interface EventLogEntry {
  id: number;
  at: number;
  text: string;
  tone: 'info' | 'good' | 'bad';
}

// --- Snapshot (math layer's view of the game) ------------------------------

/**
 * Read-only projection of the game state that the math layer needs. Decouples
 * pure formulas/engine functions from the persistence shape (SaveShape) so
 * they can be unit-tested with a structurally narrower object, and so a
 * future save format can evolve without touching the math.
 *
 * Anything the math layer reads should be on here. Persistence-only fields
 * (version, lastTick, lastSave, nextEventAt, eventLog, stats, refineQueue,
 * volatileCap) deliberately do NOT appear — if a function needs one, it
 * probably belongs in the store, not the math.
 */
export interface GameSnapshot {
  resources: Record<ResourceKey, number>;
  lifetime: Record<ResourceKey, number>;
  probes: number;
  buildQueue: BuildQueue;
  bodies: Record<string, BodyState>;
  upgrades: Record<UpgradeId, true | undefined>;
  research: Record<string, true>;
  mutations: MutationId[];
  shards: number;
  activeModifiers: ActiveModifier[];
}

// --- Derived math -----------------------------------------------------------

export interface Multipliers {
  extraction: Record<ResourceKey, number>;
  travelSpeed: number;
  fuelEfficiency: number;
  buildSpeed: number;
  hazardResist: number; // 0..0.8
  probeCostDiscount: number; // 0..0.9
  global: number;
  shardMult: number;
  autoAssign: boolean;
  unlockRefinery: boolean;
}

// --- Save shape -------------------------------------------------------------

export interface SaveShape {
  version: number;
  seed: number;
  run: number;
  resources: Record<ResourceKey, number>;
  lifetime: Record<ResourceKey, number>;
  probes: number;
  buildQueue: BuildQueue;
  /** Volatile units paid for and waiting delivery from the refinery. */
  refineQueue: RefineQueue;
  /** Effective volatile depot cap. Defaults to DEFAULT_VOLATILE_CAP for
   *  v1 saves predating the fuel-economy rework. */
  volatileCap?: number;
  bodies: Record<string, BodyState>;
  upgrades: Record<UpgradeId, true | undefined>;
  research: Record<string, true>;
  mutations: MutationId[];
  shards: number;
  activeModifiers: ActiveModifier[];
  nextEventAt: number;
  eventLog: EventLogEntry[];
  stats: {
    manualClicks: number;
    probesBuilt: number;
    diasporas: number;
    startedAt: number;
    /** Lifetime probes lost to hazard. Optional in v1 saves predating
     *  probe survival — code reads via `?? 0`. */
    probesLost?: number;
  };
  lastTick: number;
  lastSave: number;
}

export const SAVE_VERSION = 1;

import { describe, expect, it } from 'vitest';
import { generateSystem } from './generation';
import {
  applyOfflineProgress,
  handleEvent,
  tick,
  currentRates,
} from './engine';
import {
  applyProbeSurvival,
  computeMultipliers,
  extractionRate,
  hazardFactor,
} from './formulas';
import { SAVE_VERSION, type SaveShape, type SystemDef } from './types';

/** RNG that never rolls into a fractional probe loss, for tests that don't
 *  care about survival. Probe-survival tests use their own RNG. */
const noLossRng = () => 1;

function makeSave(system: SystemDef, overrides: Partial<SaveShape> = {}): SaveShape {
  const bodies: SaveShape['bodies'] = {};
  for (const b of [system.home, ...system.bodies]) {
    bodies[b.id] = {
      discovered: true,
      consumed: { minerals: 0, volatiles: 0, data: 0 },
      working: { minerals: 0, volatiles: 0, data: 0 },
      transits: [],
    };
  }
  return {
    version: SAVE_VERSION,
    seed: system.seed,
    run: system.run,
    resources: { minerals: 0, volatiles: 0, data: 0 },
    lifetime: { minerals: 0, volatiles: 0, data: 0 },
    probes: 0,
    buildQueue: { count: 0, etaMs: 0 },
    refineQueue: { pending: 0, etaMs: 0 },
    volatileCap: 5000,
    bodies,
    upgrades: {} as SaveShape['upgrades'],
    research: {},
    mutations: [],
    shards: 0,
    activeModifiers: [],
    nextEventAt: 1e12,
    eventLog: [],
    stats: { manualClicks: 0, probesBuilt: 0, diasporas: 0, startedAt: 0, probesLost: 0 },
    lastTick: 0,
    lastSave: 0,
    ...overrides,
  };
}

describe('engine', () => {
  it('adds extraction to resources and drains reserves, capped at remaining', () => {
    const system = generateSystem(1, 0);
    const body = system.bodies[0];
    const save = makeSave(system);
    save.bodies[body.id].working.minerals = 2;

    const mult = computeMultipliers(save);
    const rate = extractionRate(
      2,
      'minerals',
      body.factors.minerals,
      mult,
      hazardFactor(body.hazard, mult.hazardResist),
    );

    tick(save, system, 1000, 1000, noLossRng);

    expect(save.resources.minerals).toBeCloseTo(rate, 6);
    expect(save.lifetime.minerals).toBeCloseTo(rate, 6);
    expect(save.bodies[body.id].consumed.minerals).toBeCloseTo(rate, 6);
    expect(save.lastTick).toBe(1000);
  });

  it('caps extraction when a body is nearly exhausted', () => {
    const system = generateSystem(2, 0);
    const body = system.bodies[0];
    const save = makeSave(system);
    save.bodies[body.id].working.minerals = 100;
    save.bodies[body.id].consumed.minerals = body.reserves.minerals - 1;

    tick(save, system, 1000, 1000, noLossRng);

    expect(save.resources.minerals).toBeCloseTo(1, 6);
    expect(save.bodies[body.id].consumed.minerals).toBeCloseTo(body.reserves.minerals, 6);
  });

  it('moves arrived transit batches into the working pool', () => {
    const system = generateSystem(3, 0);
    const target = system.bodies[0].id;
    const save = makeSave(system);
    save.bodies[target].transits = [
      { id: 1, from: 'home', to: target, task: 'volatiles', count: 3, etaMs: 500, totalMs: 5000 },
    ];

    tick(save, system, 1000, 1000, noLossRng);

    expect(save.bodies[target].transits).toHaveLength(0);
    expect(save.bodies[target].working.volatiles).toBe(3);
  });

  it('keeps in-flight transit batches with reduced eta', () => {
    const system = generateSystem(4, 0);
    const target = system.bodies[0].id;
    const save = makeSave(system);
    save.bodies[target].transits = [
      { id: 1, from: 'home', to: target, task: 'minerals', count: 1, etaMs: 5000, totalMs: 5000 },
    ];

    tick(save, system, 1000, 1000, noLossRng);

    expect(save.bodies[target].transits[0].etaMs).toBe(4000);
    expect(save.bodies[target].working.minerals).toBe(0);
  });

  it('completes probes from the build queue over time', () => {
    const system = generateSystem(5, 0);
    const save = makeSave(system, { probes: 0, buildQueue: { count: 2, etaMs: 2000 } });

    tick(save, system, 6000, 6000, noLossRng);

    expect(save.probes).toBe(1);
    expect(save.buildQueue.count).toBe(1);
    expect(save.buildQueue.etaMs).toBe(1000);
  });

  it('expires timed modifiers whose time has passed', () => {
    const system = generateSystem(6, 0);
    const save = makeSave(system, {
      activeModifiers: [
        { id: 'solarFlare', kind: 'travelSpeed', value: 0.5, expiresAt: 999 },
        { id: 'meteorShower', kind: 'extraction', target: 'minerals', value: 1.5, expiresAt: 1001 },
      ],
    });

    tick(save, system, 1000, 1000, noLossRng);

    expect(save.activeModifiers).toHaveLength(1);
    expect(save.activeModifiers[0].id).toBe('meteorShower');
  });

  it('handles grant events and schedules the next one', () => {
    const system = generateSystem(7, 0);
    const derelict = system.bodies.find((b) => b.factors.data >= 1.5) ?? system.bodies[0];
    const save = makeSave(system);
    save.bodies[derelict.id].working.data = 1;
    save.nextEventAt = 1000;

    const rate = currentRates(save, system).data;
    const stubRng = () => 0.5; // indexes into EVENTS[2] = derelictSignal
    handleEvent(save, system, 1000, stubRng);

    expect(save.resources.data).toBeCloseTo(rate * 60, 6);
    expect(save.nextEventAt).toBeGreaterThan(1000);
    expect(save.eventLog).toHaveLength(1);
  });

  it('handles timed modifier events', () => {
    const system = generateSystem(8, 0);
    const save = makeSave(system, { nextEventAt: 1000 });

    handleEvent(save, system, 1000, () => 0); // EVENTS[0] = solarFlare

    expect(save.activeModifiers).toHaveLength(1);
    expect(save.activeModifiers[0].kind).toBe('travelSpeed');
    expect(save.activeModifiers[0].expiresAt).toBe(61_000);
  });

  it('caps offline progress at 24 hours and reports gains', () => {
    const system = generateSystem(9, 0);
    const body = system.bodies[0];
    const now = 100_000;
    const save = makeSave(system);
    save.bodies[body.id].working.minerals = 2;
    save.lastTick = now - 25 * 3600 * 1000;

    const report = applyOfflineProgress(save, system, now);

    expect(report.durationMs).toBe(25 * 3600 * 1000);
    expect(report.cappedMs).toBe(24 * 3600 * 1000);
    expect(report.gains.minerals).toBeGreaterThan(0);
    expect(save.lastTick).toBe(now);
    expect(save.resources.minerals).toBeCloseTo(report.gains.minerals, 6);
  });

  it('auto-discovers a body when any probe arrives', () => {
    const system = generateSystem(10, 0);
    const target = system.bodies[0].id;
    const save = makeSave(system, { probes: 5 });
    save.bodies[target].discovered = false;
    save.bodies[target].transits = [
      { id: 1, from: 'home', to: target, task: 'minerals', count: 2, etaMs: 500, totalMs: 5000 },
    ];

    tick(save, system, 1000, 1000, noLossRng);

    expect(save.bodies[target].discovered).toBe(true);
    expect(save.bodies[target].working.minerals).toBe(2);
    // Non-scout arrivals do not consume probes — they join the working pool.
    expect(save.probes).toBe(5);
  });

  it('scout arrival reveals the body and consumes the probe', () => {
    const system = generateSystem(11, 0);
    const target = system.bodies[0].id;
    const save = makeSave(system, { probes: 4 });
    save.bodies[target].discovered = false;
    save.bodies[target].transits = [
      { id: 1, from: 'home', to: target, task: 'minerals', count: 1, etaMs: 500, totalMs: 5000, scout: true },
    ];

    tick(save, system, 1000, 1000, noLossRng);

    expect(save.bodies[target].discovered).toBe(true);
    expect(save.bodies[target].working.minerals).toBe(0);
    expect(save.bodies[target].transits).toHaveLength(0);
    expect(save.probes).toBe(3);
  });

  it('loses no probes on bodies at or below the survival threshold', () => {
    const system = generateSystem(20, 0);
    // Find a body with hazard <= 0.4 (typically a quietCore or similar).
    const safe = system.bodies.find((b) => b.hazard <= 0.4) ?? system.bodies[0];
    const save = makeSave(system);
    save.bodies[safe.id].working.minerals = 50;

    tick(save, system, 60_000, 1000, () => 0); // always roll extra loss

    expect(save.bodies[safe.id].working.minerals).toBe(50);
    expect(save.stats.probesLost).toBe(0);
  });

  it('rolls probe survival on hazardous bodies and drains the working pool', () => {
    const system = generateSystem(21, 0);
    const dangerous = system.bodies[0];
    // Bump hazard directly so the test is independent of generation variance.
    dangerous.hazard = 0.5;
    const save = makeSave(system);
    save.bodies[dangerous.id].working.minerals = 1000;

    // 1000 probes at hazard 0.5 over 60s: expected ≈ 6 lost.
    tick(save, system, 60_000, 1000, () => 1); // never extra fractional roll

    expect(save.bodies[dangerous.id].working.minerals).toBeLessThan(1000);
    expect(save.bodies[dangerous.id].working.minerals).toBeGreaterThan(990);
    expect(save.stats.probesLost).toBeGreaterThan(0);
    expect(save.stats.probesLost).toBeLessThan(15);
  });

  it('hazard resistance halves the per-tick death probability', () => {
    // Drive applyProbeSurvival directly for an apples-to-apples comparison
    // that doesn't depend on the generated system's exact hazard.
    const a = applyProbeSurvival(10_000, 0.5, 0, 100, () => 1);
    const b = applyProbeSurvival(10_000, 0.5, 0.5, 100, () => 1);
    // a: 10_000 * (1 - 0.9999^100) ≈ 10_000 * 0.00995 ≈ 99.5
    // b: 10_000 * (1 - 0.99995^100) ≈ 10_000 * 0.00499 ≈ 49.9
    expect(a.lost).toBeGreaterThan(b.lost * 1.5);
    expect(a.lost).toBeLessThan(b.lost * 2.5);
  });

  it('increments save.stats.probesLost and drains probes from the largest task first', () => {
    const system = generateSystem(23, 0);
    const dangerous = system.bodies[0];
    dangerous.hazard = 0.85; // worst case
    const save = makeSave(system);
    save.bodies[dangerous.id].working.minerals = 5;
    save.bodies[dangerous.id].working.volatiles = 3;
    save.bodies[dangerous.id].working.data = 1;
    const before = save.bodies[dangerous.id].working.minerals;

    tick(save, system, 30_000, 1000, () => 1);

    // At hazard 0.85, no resist, 9 probes total:
    // 0.45 * 0.001 * 9 * 30 ≈ 0.1215 → floor=0, fractional=0.1215, rng=1 → no extra
    // So lost=0 in this single tick. Use a much longer exposure to force loss.
    // 9 probes × 0.45e-3 × 600s ≈ 2.43 → floor=2, no extra (rng=1) = 2
    // Drain minerals first (largest), then... only 2, still minerals.
    tick(save, system, 600_000, 2000, () => 1);
    expect(save.stats.probesLost).toBeGreaterThan(0);
    expect(save.bodies[dangerous.id].working.minerals).toBeLessThan(before);
  });

  it('offline progress applies probe survival to working pools', () => {
    const system = generateSystem(24, 0);
    const dangerous = system.bodies[0];
    dangerous.hazard = 0.85;
    const save = makeSave(system);
    save.bodies[dangerous.id].working.minerals = 50;
    const now = 10_000;
    save.lastTick = now - 60 * 60 * 1000; // 1h offline

    applyOfflineProgress(save, system, now);

    // 50 × 0.45e-3 × 60s = 1.35 → floor=1, so at least one probe lost.
    expect(save.stats.probesLost).toBeGreaterThan(0);
    expect(save.bodies[dangerous.id].working.minerals).toBeLessThan(50);
  });

  it('delivers queued refinery volatiles over time and credits lifetime', () => {
    const system = generateSystem(30, 0);
    const save = makeSave(system);
    save.refineQueue = { pending: 3, etaMs: 2_000 };
    save.resources = { minerals: 0, volatiles: 0, data: 0 };
    save.lifetime = { minerals: 0, volatiles: 0, data: 0 };

    // First 2s tick: delivers 1 volatile, queue has 2 left, etaMs set to 2_000.
    tick(save, system, 2_000, 1000, () => 1);
    expect(save.resources.volatiles).toBe(1);
    expect(save.lifetime.volatiles).toBe(1);
    expect(save.refineQueue.pending).toBe(2);

    // Second 2s tick: delivers another, queue has 1 left.
    tick(save, system, 2_000, 2000, () => 1);
    expect(save.resources.volatiles).toBe(2);
    expect(save.refineQueue.pending).toBe(1);

    // Third 2s tick: delivers the last.
    tick(save, system, 2_000, 3000, () => 1);
    expect(save.resources.volatiles).toBe(3);
    expect(save.refineQueue.pending).toBe(0);
    expect(save.refineQueue.etaMs).toBe(0);
  });

  it('refinery pauses delivery when the depot is full', () => {
    const system = generateSystem(31, 0);
    const save = makeSave(system);
    save.volatileCap = 2;
    save.refineQueue = { pending: 3, etaMs: 2_000 };
    save.resources = { minerals: 0, volatiles: 2, data: 0 };
    save.lifetime = { minerals: 0, volatiles: 2, data: 0 };

    tick(save, system, 2_000, 1000, () => 1);

    // Cap full: no delivery, queue preserved for later.
    expect(save.resources.volatiles).toBe(2);
    expect(save.refineQueue.pending).toBe(3);
    expect(save.refineQueue.etaMs).toBe(0);

    // Player spends a volatile: next tick should deliver one (still 1 room).
    save.resources.volatiles = 1;
    tick(save, system, 2_000, 2000, () => 1);
    expect(save.resources.volatiles).toBe(2);
    expect(save.refineQueue.pending).toBe(2);
  });

  it('volatile grant events respect the depot cap', () => {
    const system = generateSystem(32, 0);
    const body = system.bodies[0];
    const save = makeSave(system);
    save.bodies[body.id].working.data = 1;
    save.nextEventAt = 1000;
    save.volatileCap = 1;
    save.resources = { minerals: 0, volatiles: 1, data: 0 };

    const stubRng = () => 0.9; // indexes into EVENTS[4] = rogueAI (modifier, not grant)
    // Try a grant event instead: EVENTS[3] = fuelCache (grant volatiles).
    const fuelCacheRng = () => 0.6; // EVENTS[3]
    handleEvent(save, system, 1000, fuelCacheRng);
    // Cap was already 1; grant of secondsOfRate=60 worth of volatiles is
    // clamped to whatever room remains (zero in this case).
    expect(save.resources.volatiles).toBe(1);
    // void unused locals for linter
    void stubRng;
  });
});

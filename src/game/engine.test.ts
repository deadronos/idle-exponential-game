import { describe, expect, it } from 'vitest';
import { generateSystem } from './generation';
import {
  applyOfflineProgress,
  handleEvent,
  tick,
  currentRates,
} from './engine';
import { computeMultipliers, extractionRate, hazardFactor } from './formulas';
import { SAVE_VERSION, type SaveShape, type SystemDef } from './types';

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
    bodies,
    upgrades: {} as SaveShape['upgrades'],
    research: {},
    mutations: [],
    shards: 0,
    activeModifiers: [],
    nextEventAt: 1e12,
    eventLog: [],
    stats: { manualClicks: 0, probesBuilt: 0, diasporas: 0, startedAt: 0 },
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

    tick(save, system, 1000, 1000);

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

    tick(save, system, 1000, 1000);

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

    tick(save, system, 1000, 1000);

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

    tick(save, system, 1000, 1000);

    expect(save.bodies[target].transits[0].etaMs).toBe(4000);
    expect(save.bodies[target].working.minerals).toBe(0);
  });

  it('completes probes from the build queue over time', () => {
    const system = generateSystem(5, 0);
    const save = makeSave(system, { probes: 0, buildQueue: { count: 2, etaMs: 2000 } });

    tick(save, system, 6000, 6000);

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

    tick(save, system, 1000, 1000);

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

    tick(save, system, 1000, 1000);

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

    tick(save, system, 1000, 1000);

    expect(save.bodies[target].discovered).toBe(true);
    expect(save.bodies[target].working.minerals).toBe(0);
    expect(save.bodies[target].transits).toHaveLength(0);
    expect(save.probes).toBe(3);
  });
});

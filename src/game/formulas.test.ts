import { describe, expect, it } from 'vitest';
import { generateSystem } from './generation';
import {
  computeMultipliers,
  diasporaPreview,
  distance,
  extractionRate,
  fuelCost,
  hazardFactor,
  probeCost,
  remainingReserves,
  shardsFromLifetime,
  travelMs,
} from './formulas';
import { SAVE_VERSION, type SaveShape } from './types';

function makeSave(overrides: Partial<SaveShape> = {}): SaveShape {
  return {
    version: SAVE_VERSION,
    seed: 1,
    run: 0,
    resources: { minerals: 0, volatiles: 0, data: 0 },
    lifetime: { minerals: 0, volatiles: 0, data: 0 },
    probes: 2,
    buildQueue: { count: 0, etaMs: 0 },
    bodies: {},
    upgrades: {} as SaveShape['upgrades'],
    research: {},
    mutations: [],
    shards: 0,
    activeModifiers: [],
    nextEventAt: 0,
    eventLog: [],
    stats: { manualClicks: 0, probesBuilt: 0, diasporas: 0, startedAt: 0 },
    lastTick: 0,
    lastSave: 0,
    ...overrides,
  };
}

describe('formulas', () => {
  it('computes exponential probe cost with discount', () => {
    expect(probeCost(0)).toBeCloseTo(10, 6);
    expect(probeCost(10)).toBeCloseTo(10 * Math.pow(1.15, 10), 6);
    expect(probeCost(5, 0.15)).toBeCloseTo(10 * Math.pow(1.15, 5) * 0.85, 6);
  });

  it('computes travel time and fuel cost from distance', () => {
    expect(travelMs(300)).toBeCloseTo(5000, 6);
    expect(travelMs(300, 1.4)).toBeCloseTo((300 / (60 * 1.4)) * 1000, 6);
    expect(fuelCost(300, 3, 0.75)).toBeCloseTo(300 * 0.05 * 3 * 0.75, 6);
  });

  it('computes orbital distance between bodies', () => {
    const a = { orbitRadius: 140, orbitAngle: 0 };
    const b = { orbitRadius: 180, orbitAngle: 0 };
    expect(distance(a, b)).toBeCloseTo(40, 6);
  });

  it('reduces extraction by hazard unless resisted', () => {
    expect(hazardFactor(0.4, 0)).toBeCloseTo(0.6, 6);
    expect(hazardFactor(0.4, 0.5)).toBeCloseTo(0.8, 6);
    expect(hazardFactor(0.4, 1)).toBeCloseTo(1, 6);
  });

  it('computes extraction rate from probes, body factor, and multipliers', () => {
    const mult = {
      extraction: { minerals: 1, volatiles: 1, data: 1 },
      global: 1,
      shardMult: 1,
    };
    const rate = extractionRate(5, 'minerals', 1.2, mult as never, 0.6);
    expect(rate).toBeCloseTo(5 * 1 * 1.2 * 0.6, 6);
  });

  it('caps remaining reserves at zero', () => {
    const system = generateSystem(1, 0);
    const body = system.bodies[0];
    const remaining = remainingReserves(
      body,
      { minerals: body.reserves.minerals + 50, volatiles: 0, data: 0 },
    );
    expect(remaining.minerals).toBe(0);
    expect(remaining.volatiles).toBe(body.reserves.volatiles);
  });

  it('computes prestige shards from lifetime minerals', () => {
    expect(shardsFromLifetime(0)).toBe(0);
    expect(shardsFromLifetime(999)).toBe(2);
    expect(shardsFromLifetime(1e6)).toBe(6);
    expect(shardsFromLifetime(1e20)).toBe(20);
  });

  it('folds upgrades, research, mutations, shards, and events into multipliers', () => {
    const save = makeSave({
      upgrades: { probeChassis: true } as SaveShape['upgrades'],
      research: { 'met.refined': true, 'auto.coordination': true },
      mutations: ['mineralOverdrive', 'cheapReplication'],
      shards: 4,
      activeModifiers: [
        { id: 'meteorShower', kind: 'extraction', target: 'minerals', value: 1.5, expiresAt: 0 },
      ],
    });
    const mult = computeMultipliers(save);
    expect(mult.extraction.minerals).toBeCloseTo(1.5 * 1.25 * 1.2 * 1.5, 6);
    expect(mult.extraction.volatiles).toBeCloseTo(1, 6);
    expect(mult.global).toBeCloseTo(1.25, 6);
    expect(mult.shardMult).toBeCloseTo(Math.pow(1.5, 4), 6);
    expect(mult.probeCostDiscount).toBeCloseTo(0.15, 6);
  });

  it('previews diaspora shards and multiplier', () => {
    const save = makeSave({ lifetime: { minerals: 1e6, volatiles: 0, data: 0 } });
    const preview = diasporaPreview(save);
    expect(preview.newShards).toBe(6);
    expect(preview.totalShards).toBe(6);
    expect(preview.nextMult).toBeCloseTo(Math.pow(1.5, 6), 6);
  });
});

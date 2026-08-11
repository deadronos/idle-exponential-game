import { describe, expect, it } from 'vitest';
import { generateSystem } from './generation';
import {
  addVolatilesCapped,
  computeMultipliers,
  DEFAULT_VOLATILE_CAP,
  diasporaPreview,
  distance,
  extractionRate,
  fuelCost,
  hazardFactor,
  probeCost,
  remainingReserves,
  shardsFromLifetime,
  skimRebate,
  travelMs,
  volatileCap,
} from './formulas';
import { makeSave, makeSnapshot } from '../test/saveFactory';
import type { BodyDef, GameSnapshot } from './types';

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
      upgrades: { probeChassis: true } as GameSnapshot['upgrades'],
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

  it('math layer accepts a narrow GameSnapshot (no SaveShape fields)', () => {
    // Regression net for issue #5: computeMultipliers / diasporaPreview /
    // currentRates must take the structurally narrower GameSnapshot, not
    // SaveShape. Building a snapshot without version/lastTick/refineQueue/
    // volatileCap/stats should type-check and run the math without errors.
    const snap = makeSnapshot({
      shards: 2,
      upgrades: { probeChassis: true } as GameSnapshot['upgrades'],
      mutations: ['mineralOverdrive'],
      activeModifiers: [
        { id: 'solarFlare', kind: 'travelSpeed', value: 1.4, expiresAt: 0 },
      ],
    });

    const mult = computeMultipliers(snap);
    expect(mult.shardMult).toBeCloseTo(Math.pow(1.5, 2), 6);
    expect(mult.travelSpeed).toBeCloseTo(1.4, 6);
    expect(mult.extraction.minerals).toBeCloseTo(1.5 * 1.2, 6);

    const preview = diasporaPreview(snap);
    expect(preview.totalShards).toBe(2); // lifetime = 0, no gain
    expect(preview.ready).toBe(false);
  });

  it('previews diaspora shards and multiplier', () => {
    const save = makeSave({ lifetime: { minerals: 1e6, volatiles: 0, data: 0 } });
    const preview = diasporaPreview(save);
    expect(preview.newShards).toBe(6);
    expect(preview.totalShards).toBe(6);
    expect(preview.nextMult).toBeCloseTo(Math.pow(1.5, 6), 6);
  });

  it('skims nothing from non-atmospheric bodies', () => {
    const rocky: BodyDef = {
      id: 'r', name: 'R', type: 'rocky',
      orbitRadius: 200, orbitAngle: 0, size: 14, color: '',
      reserves: { minerals: 0, volatiles: 0, data: 0 },
      factors: { minerals: 1, volatiles: 0.25, data: 0.2 },
      hazard: 0.1, modifier: null,
    };
    expect(skimRebate(rocky, 100, 5)).toBe(0);
    expect(skimRebate(null, 100, 5)).toBe(0);
    expect(skimRebate(rocky, 100, 0)).toBe(0);
  });

  it('skims 10% of distance-fuel from gas and ice bodies', () => {
    const gas: BodyDef = {
      id: 'g', name: 'G', type: 'gas',
      orbitRadius: 200, orbitAngle: 0, size: 22, color: '',
      reserves: { minerals: 0, volatiles: 0, data: 0 },
      factors: { minerals: 0.1, volatiles: 1.6, data: 0.4 },
      hazard: 0.1, modifier: null,
    };
    const ice: BodyDef = { ...gas, id: 'i', type: 'ice' };
    // 5 probes, dist 100 → 5 * 100 * 0.05 * 0.1 = 2.5V back.
    expect(skimRebate(gas, 100, 5)).toBeCloseTo(2.5, 6);
    expect(skimRebate(ice, 100, 5)).toBeCloseTo(2.5, 6);
    expect(skimRebate(gas, 200, 1)).toBeCloseTo(1.0, 6);
  });

  it('defaults the volatile cap to 5,000 for v1 saves', () => {
    const save = makeSave();
    expect(volatileCap(save)).toBe(DEFAULT_VOLATILE_CAP);
    expect(volatileCap({ ...save, volatileCap: 100_000 })).toBe(100_000);
    expect(volatileCap({ ...save, volatileCap: undefined })).toBe(DEFAULT_VOLATILE_CAP);
  });

  it('addVolatilesCapped clamps to the depot cap and credits lifetime', () => {
    const save = makeSave({ resources: { minerals: 0, volatiles: 4900, data: 0 } });
    addVolatilesCapped(save, 500);
    expect(save.resources.volatiles).toBe(DEFAULT_VOLATILE_CAP);
    expect(save.lifetime.volatiles).toBe(100); // 500 - 400 wasted
  });
});

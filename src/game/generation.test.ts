import { describe, expect, it } from 'vitest';
import { generateSystem, BODY_MODIFIERS } from './generation';

describe('generateSystem', () => {
  it('is deterministic for the same seed', () => {
    expect(generateSystem(123, 0)).toEqual(generateSystem(123, 0));
  });

  it('produces different systems for different seeds', () => {
    const a = generateSystem(123, 0);
    const b = generateSystem(987, 0);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });

  it('always includes a home Foundry at orbit 140 and nine bodies', () => {
    const system = generateSystem(1, 0);
    expect(system.home.id).toBe('home');
    expect(system.home.orbitRadius).toBe(140);
    expect(system.bodies).toHaveLength(9);
  });

  it('gives every generated body unique ids, valid factors, and finite reserves', () => {
    const system = generateSystem(42, 0);
    const ids = new Set(system.bodies.map((b) => b.id));
    expect(ids.size).toBe(9);
    for (const body of system.bodies) {
      for (const res of ['minerals', 'volatiles', 'data'] as const) {
        expect(body.reserves[res]).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(body.reserves[res])).toBe(true);
        expect(body.factors[res]).toBeGreaterThanOrEqual(0.1);
        expect(body.factors[res]).toBeLessThanOrEqual(4);
      }
      expect(body.hazard).toBeGreaterThanOrEqual(0);
      expect(body.hazard).toBeLessThanOrEqual(0.85);
      if (body.modifier !== null) {
        expect(BODY_MODIFIERS[body.modifier]).toBeDefined();
      }
    }
  });

  it('guarantees at least one rocky and one ice body (minerals + volatiles)', () => {
    const system = generateSystem(7, 0);
    const types = system.bodies.map((b) => b.type);
    expect(types).toContain('rocky');
    expect(types).toContain('ice');
  });

  it('scales reserves up with the diaspora run number', () => {
    const run0 = generateSystem(5, 0);
    const run3 = generateSystem(5, 3);
    const sum = (s: typeof run0) =>
      s.bodies.reduce((acc, b) => acc + b.reserves.minerals, 0);
    expect(sum(run3)).toBeGreaterThan(sum(run0));
  });
});

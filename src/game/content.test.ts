import { describe, expect, it } from 'vitest';
import { EVENTS, MUTATIONS, MUTATION_IDS, RESEARCH, UPGRADES, UPGRADE_ORDER } from './content';

describe('content catalogues', () => {
  it('has six upgrades and every effect kind is valid', () => {
    expect(UPGRADE_ORDER).toHaveLength(6);
    for (const id of UPGRADE_ORDER) {
      expect(UPGRADES[id]).toBeDefined();
      expect(['extractionMultiplier', 'travelSpeed', 'fuelEfficiency', 'buildSpeed', 'volatileCap']).toContain(
        UPGRADES[id].effect.kind,
      );
    }
  });

  it('has thirteen research nodes with resolvable prerequisites', () => {
    expect(RESEARCH).toHaveLength(13);
    const ids = new Set(RESEARCH.map((r) => r.id));
    expect(ids.size).toBe(13);
    for (const r of RESEARCH) {
      for (const req of r.requires) {
        expect(ids.has(req)).toBe(true);
      }
    }
  });

  it('has at least eight mutations with unique ids', () => {
    expect(MUTATION_IDS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(MUTATION_IDS).size).toBe(MUTATION_IDS.length);
    for (const id of MUTATION_IDS) {
      expect(MUTATIONS[id]).toBeDefined();
    }
  });

  it('has at least five events', () => {
    expect(EVENTS.length).toBeGreaterThanOrEqual(5);
  });
});

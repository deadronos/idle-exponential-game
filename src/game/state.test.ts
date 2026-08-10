import { beforeEach, describe, expect, it } from 'vitest';
import { MUTATION_IDS } from './content';
import { generateSystem } from './generation';
import { distance, fuelCost, SCOUT_FUEL_MULT, travelMs } from './formulas';
import { useGame } from './state';

function system() {
  const s = useGame.getState();
  return generateSystem(s.seed, s.run);
}

describe('game store', () => {
  beforeEach(() => {
    useGame.getState().reset();
  });

  it('buys a probe into the build queue when affordable', () => {
    const { buyProbe } = useGame.getState();
    buyProbe();
    expect(useGame.getState().buildQueue.count).toBe(0);
    expect(useGame.getState().resources.minerals).toBe(0);

    useGame.setState({ probes: 0, resources: { minerals: 1000, volatiles: 0, data: 0 } });
    buyProbe();
    const s = useGame.getState();
    expect(s.buildQueue.count).toBe(1);
    expect(s.buildQueue.etaMs).toBeGreaterThan(0);
    expect(s.resources.minerals).toBeCloseTo(990, 6);
  });

  it('blocks launches without enough fuel', () => {
    useGame.setState({ probes: 3, resources: { minerals: 0, volatiles: 0, data: 0 } });
    const target = system().bodies[0].id;
    useGame.getState().send(target, 'minerals', 1);
    const s = useGame.getState();
    expect(s.bodies[target].transits).toHaveLength(0);
    expect(s.bodies[target].working.minerals).toBe(0);
    expect(s.resources.volatiles).toBe(0);
  });

  it('starts with a probe and a seed fuel reserve', () => {
    const s = useGame.getState();
    expect(s.probes).toBe(1);
    expect(s.resources.volatiles).toBe(150);
  });

  it('launches probes when fuel is available and charges travel costs', () => {
    const sys = system();
    const target = sys.bodies[0];
    const dist = Math.hypot(
      Math.cos(target.orbitAngle) * target.orbitRadius - 140,
      Math.sin(target.orbitAngle) * target.orbitRadius,
    );
    const fuel = fuelCost(dist, 2, 1);
    useGame.setState({ probes: 3, resources: { minerals: 0, volatiles: fuel + 10, data: 0 } });
    useGame.getState().send(target.id, 'minerals', 2);
    const s = useGame.getState();
    expect(s.bodies[target.id].transits).toHaveLength(1);
    expect(s.bodies[target.id].transits[0].count).toBe(2);
    expect(s.bodies[target.id].transits[0].etaMs).toBeCloseTo(travelMs(dist, 1), 6);
    expect(s.resources.volatiles).toBeCloseTo(10, 6);
  });

  it('recalls working probes into a home-bound transit batch', () => {
    const sys = system();
    const target = sys.bodies[0];
    const dist = Math.hypot(
      Math.cos(target.orbitAngle) * target.orbitRadius - 140,
      Math.sin(target.orbitAngle) * target.orbitRadius,
    );
    useGame.setState({
      probes: 2,
      resources: { minerals: 0, volatiles: fuelCost(dist, 2, 1) * 2 + 10, data: 0 },
    });
    const st = useGame.getState();
    st.bodies[target.id].working.minerals = 2;
    st.recall(target.id, 'minerals', 1);
    const s = useGame.getState();
    expect(s.bodies[target.id].working.minerals).toBe(1);
    expect(s.bodies[target.id].transits).toHaveLength(1);
    expect(s.bodies[target.id].transits[0].to).toBe('home');
  });

  it('resets everything on diaspora and applies shards, run, and mutation', () => {
    const st = useGame.getState();
    st.shards = 3;
    st.run = 2;
    st.lifetime = { minerals: 1e6, volatiles: 1e4, data: 1e3 };
    st.resources = { minerals: 5000, volatiles: 500, data: 50 };

    st.diaspora(MUTATION_IDS[0]);

    const s = useGame.getState();
    expect(s.run).toBe(3);
    expect(s.shards).toBe(3 + 6);
    expect(s.mutations).toEqual([MUTATION_IDS[0]]);
    expect(s.resources.minerals).toBe(0);
    expect(s.buildQueue.count).toBe(0);
    expect(s.stats.diasporas).toBe(1);
  });

  it('applies startProbes mutations to the initial swarm', () => {
    const st = useGame.getState();
    st.shards = 3;
    st.run = 2;
    st.lifetime = { minerals: 1e6, volatiles: 1e4, data: 1e3 };
    st.diaspora('seedSwarm');
    expect(useGame.getState().probes).toBe(3); // 1 base + 2 from mutation
  });

  it('rejects diaspora before the threshold', () => {
    const st = useGame.getState();
    st.lifetime = { minerals: 1000, volatiles: 0, data: 0 };
    const before = st.shards;
    st.diaspora(MUTATION_IDS[0]);
    expect(useGame.getState().shards).toBe(before);
    expect(useGame.getState().run).toBe(0);
  });

  it('starts with only the home body discovered', () => {
    const s = useGame.getState();
    expect(s.bodies['home']?.discovered).toBe(true);
    for (const id of Object.keys(s.bodies)) {
      if (id === 'home') continue;
      expect(s.bodies[id]?.discovered).toBe(false);
    }
  });

  it('sendScout charges scout-rate fuel and creates a scout transit', () => {
    const sys = system();
    const target = sys.bodies[0];
    const dist = Math.hypot(
      Math.cos(target.orbitAngle) * target.orbitRadius - 140,
      Math.sin(target.orbitAngle) * target.orbitRadius,
    );
    const fuel = fuelCost(dist, 1, 1) * SCOUT_FUEL_MULT;
    useGame.setState({ probes: 2, resources: { minerals: 0, volatiles: fuel + 5, data: 0 } });

    const ok = useGame.getState().sendScout(target.id);
    expect(ok).toBe(true);

    const s = useGame.getState();
    expect(s.bodies[target.id].transits).toHaveLength(1);
    expect(s.bodies[target.id].transits[0].scout).toBe(true);
    expect(s.bodies[target.id].transits[0].count).toBe(1);
    expect(s.bodies[target.id].transits[0].etaMs).toBeCloseTo(travelMs(dist, 1), 6);
    expect(s.resources.volatiles).toBeCloseTo(5, 6);
    // Probes aren't decremented at launch (they're in transit), but the
    // probe is consumed when the scout arrives (covered in engine tests).
    expect(s.probes).toBe(2);
  });

  it('sendScout refuses to launch without an idle probe or fuel', () => {
    const sys = system();
    const target = sys.bodies[0];
    useGame.setState({ probes: 0, resources: { minerals: 0, volatiles: 1000, data: 0 } });
    expect(useGame.getState().sendScout(target.id)).toBe(false);

    useGame.setState({ probes: 5, resources: { minerals: 0, volatiles: 0, data: 0 } });
    expect(useGame.getState().sendScout(target.id)).toBe(false);
  });

  it('sendScout refuses on an already-discovered body', () => {
    const sys = system();
    const target = sys.bodies[0];
    useGame.setState({
      probes: 3,
      resources: { minerals: 0, volatiles: 1000, data: 0 },
      bodies: {
        ...useGame.getState().bodies,
        [target.id]: { ...useGame.getState().bodies[target.id], discovered: true },
      },
    });
    const before = useGame.getState().resources.volatiles;
    expect(useGame.getState().sendScout(target.id)).toBe(false);
    expect(useGame.getState().resources.volatiles).toBe(before);
  });

  it('refineVolatiles requires the research and charges 10 minerals per volatile', () => {
    const st = useGame.getState();
    useGame.setState({ resources: { minerals: 100, volatiles: 0, data: 0 } });
    // No research: refused.
    expect(useGame.getState().refineVolatiles(1)).toBe(false);
    expect(useGame.getState().resources.minerals).toBe(100);

    // With research: 3 volatiles cost 30 minerals and queue 3 batches.
    useGame.setState({
      research: { ...st.research, 'met.refinery': true },
      resources: { minerals: 100, volatiles: 0, data: 0 },
    });
    expect(useGame.getState().refineVolatiles(3)).toBe(true);
    const s = useGame.getState();
    expect(s.resources.minerals).toBe(70);
    expect(s.refineQueue.pending).toBe(3);
    expect(s.refineQueue.etaMs).toBeGreaterThan(0);
  });

  it('refineVolatiles refuses to overdraw minerals', () => {
    useGame.setState({
      research: { 'met.refinery': true },
      resources: { minerals: 5, volatiles: 0, data: 0 },
    });
    expect(useGame.getState().refineVolatiles(1)).toBe(false);
    expect(useGame.getState().refineQueue.pending).toBe(0);
  });

  it('recall from a gas giant refunds a skim rebate of distance-fuel', () => {
    const sys = system();
    // Find a gas or ice body for the skim test.
    const atmospheric =
      sys.bodies.find((b) => b.type === 'gas' || b.type === 'ice') ?? sys.bodies[0];
    // Force a known type for determinism.
    atmospheric.type = 'gas';
    const dist = distance(system().home, atmospheric);
    const fuel = fuelCost(dist, 3, 1);
    const expectedSkim = dist * 0.05 * 3 * 0.1; // 10% of distance-fuel
    useGame.setState({
      probes: 3,
      resources: { minerals: 0, volatiles: 2000, data: 0 },
      bodies: {
        ...useGame.getState().bodies,
        [atmospheric.id]: {
          ...useGame.getState().bodies[atmospheric.id],
          discovered: true,
          working: { minerals: 3, volatiles: 0, data: 0 },
        },
      },
    });
    const before = useGame.getState().resources.volatiles;
    useGame.getState().recall(atmospheric.id, 'minerals', 3);
    const s = useGame.getState();
    // Net cost: fuel - skim = fuel - expectedSkim.
    expect(s.resources.volatiles).toBeCloseTo(before - fuel + expectedSkim, 6);
  });

  it('recall from a rocky body charges full fuel with no skim rebate', () => {
    // Locks in the tryLaunch contract: skim is only for gas/ice bodies, and
    // the cap-clamp in recall is a no-op when skim is 0. Rocky bodies must
    // pay the full distance-fuel.
    const sys = system();
    const rocky = sys.bodies.find((b) => b.type === 'rocky') ?? sys.bodies[0];
    rocky.type = 'rocky';
    const dist = distance(system().home, rocky);
    const fuel = fuelCost(dist, 2, 1);
    useGame.setState({
      probes: 2,
      resources: { minerals: 0, volatiles: fuel + 50, data: 0 },
      bodies: {
        ...useGame.getState().bodies,
        [rocky.id]: {
          ...useGame.getState().bodies[rocky.id],
          discovered: true,
          working: { minerals: 2, volatiles: 0, data: 0 },
        },
      },
    });
    const before = useGame.getState().resources.volatiles;
    useGame.getState().recall(rocky.id, 'minerals', 2);
    const s = useGame.getState();
    // Full fuel charged, no rebate.
    expect(s.resources.volatiles).toBeCloseTo(before - fuel, 6);
  });

  it('buying Fuel Depot Mk II raises the volatile cap to 100,000', () => {
    const st = useGame.getState();
    useGame.setState({
      resources: { minerals: 1_000_000, volatiles: 100_000, data: 1000 },
    });
    expect(useGame.getState().volatileCap).toBe(5_000);
    expect(useGame.getState().buyUpgrade('fuelDepotMk2')).toBe(true);
    expect(useGame.getState().volatileCap).toBe(100_000);
    expect(useGame.getState().upgrades['fuelDepotMk2']).toBe(true);
    // Idempotent.
    expect(useGame.getState().buyUpgrade('fuelDepotMk2')).toBe(false);
    // unused to satisfy linter
    void st;
  });
});

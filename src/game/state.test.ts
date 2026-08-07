import { beforeEach, describe, expect, it } from 'vitest';
import { generateSystem } from './generation';
import { fuelCost, travelMs } from './formulas';
import { useGame } from './state';
import { MUTATION_IDS } from './content';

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
});

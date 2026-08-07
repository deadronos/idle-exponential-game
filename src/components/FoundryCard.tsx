import { probeCost } from '../game/formulas';
import { useGame } from '../game/state';
import { useDerived } from '../hooks/useDerived';
import { formatDuration, formatNumber } from '../utils/number';

export default function FoundryCard() {
  const resources = useGame((s) => s.resources);
  const probes = useGame((s) => s.probes);
  const buildQueue = useGame((s) => s.buildQueue);
  const buyProbe = useGame((s) => s.buyProbe);
  const autoAssign = useGame((s) => s.autoAssign);
  const { mult, idle, buildQueue: derivedQueue } = useDerived();

  const cost = probeCost(probes, mult.probeCostDiscount);
  const affordable = resources.minerals >= cost;
  const building = buildQueue.count > 0;

  return (
    <div className="panel flex flex-col gap-2 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wider text-muted">Foundry-01</span>
        <span className="text-xs text-muted">
          {probes} probes · <span className="text-white">{idle} idle</span>
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button
          className="btn btn-primary flex-1"
          disabled={!affordable}
          onClick={buyProbe}
          title="Hotkey: 1"
        >
          Fabricate probe · {formatNumber(cost)} minerals
        </button>
        {mult.autoAssign && (
          <button className="btn" onClick={autoAssign} title="Auto-route idle probes">
            Auto-route
          </button>
        )}
      </div>
      {building && (
        <div className="text-[11px] text-muted">
          Queue: {buildQueue.count} probe{buildQueue.count > 1 ? 's' : ''} ·{' '}
          {formatDuration(buildQueue.etaMs)} to next · {formatDuration(derivedQueue.perUnitMs)} each
        </div>
      )}
      {!mult.autoAssign && (
        <div className="text-[10px] text-muted">Research Autonomous Routing to let the swarm route itself.</div>
      )}
    </div>
  );
}

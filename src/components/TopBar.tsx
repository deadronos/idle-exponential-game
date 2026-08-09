import { useGame } from '../game/state';
import { useDerived } from '../hooks/useDerived';
import { formatNumber } from '../utils/number';

export type PanelId = 'research' | 'upgrades' | 'stats' | 'save' | 'fleet';

interface Props {
  onOpen: (panel: PanelId) => void;
  onOpenPrestige: () => void;
}

export default function TopBar({ onOpen, onOpenPrestige }: Props) {
  const resources = useGame((s) => s.resources);
  const probes = useGame((s) => s.probes);
  const shards = useGame((s) => s.shards);
  const refineVolatiles = useGame((s) => s.refineVolatiles);
  const { idle, mult, volatileCap, refineQueue } = useDerived();

  const canRefine = mult.unlockRefinery && resources.minerals >= 10 && idle >= 0;
  const pendingRefine = refineQueue.pending;

  const btn =
    'rounded border border-border bg-bg/60 px-2 py-1 text-xs text-muted hover:border-accent hover:text-white transition-colors';

  return (
    <header className="flex items-center gap-4 border-b border-border bg-bg/90 px-4 py-2 text-sm">
      <div className="flex flex-col leading-tight">
        <span className="font-bold tracking-[0.25em] text-accent">PROGENITOR</span>
        <span className="text-[10px] text-muted">von Neumann replication sim</span>
      </div>
      <ResourceCell label="Minerals" value={formatNumber(resources.minerals)} />
      <ResourceCell
        label="Volatiles"
        value={formatNumber(resources.volatiles)}
        hint={`/ ${formatNumber(volatileCap)}`}
        hintTone={resources.volatiles >= volatileCap ? 'text-rose-300' : 'text-muted'}
      />
      <ResourceCell label="Data" value={formatNumber(resources.data)} />
      {mult.unlockRefinery && (
        <button
          className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-xs text-amber-200 hover:bg-amber-500/20 disabled:opacity-40 transition-colors"
          disabled={!canRefine}
          onClick={() => refineVolatiles(1)}
          title={
            canRefine
              ? 'Convert 10 minerals into 1 volatile. Slow delivery, capped by the depot.'
              : resources.minerals < 10
              ? 'Need 10 minerals to refine 1 volatile'
              : 'Refinery research required'
          }
        >
          Refine +1
          {pendingRefine > 0 && (
            <span className="ml-1 text-amber-300/80">({pendingRefine} queued)</span>
          )}
        </button>
      )}
      <div className="flex flex-col leading-tight">
        <span className="text-[10px] uppercase text-muted">Probes</span>
        <span className="tabular-nums text-white">
          {probes} <span className="text-muted">({idle} idle)</span>
        </span>
      </div>
      <div className="flex flex-col leading-tight">
        <span className="text-[10px] uppercase text-muted">Shards</span>
        <span className="tabular-nums text-purple-300">{shards}</span>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <button className={btn} onClick={() => onOpen('fleet')}>
          Fleet
        </button>
        <button className={btn} onClick={() => onOpen('research')}>
          Research <span className="text-muted">R</span>
        </button>
        <button className={btn} onClick={() => onOpen('upgrades')}>
          Upgrades <span className="text-muted">U</span>
        </button>
        <button className={btn} onClick={() => onOpen('save')}>
          Save <span className="text-muted">S</span>
        </button>
        <button
          className="rounded border border-purple-500/40 bg-purple-500/10 px-2 py-1 text-xs text-purple-200 hover:bg-purple-500/20 transition-colors"
          onClick={onOpenPrestige}
        >
          Diaspora <span className="text-purple-300/70">P</span>
        </button>
      </div>
    </header>
  );
}

function ResourceCell({
  label,
  value,
  hint,
  hintTone = 'text-muted',
}: {
  label: string;
  value: string;
  hint?: string;
  hintTone?: string;
}) {
  return (
    <div className="flex flex-col leading-tight">
      <span className="text-[10px] uppercase text-muted">{label}</span>
      <span className="tabular-nums text-white">
        {value}
        {hint && <span className={`ml-1 ${hintTone}`}>{hint}</span>}
      </span>
    </div>
  );
}

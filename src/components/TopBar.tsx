import { useGame } from '../game/state';
import { useDerived } from '../hooks/useDerived';
import type { ResourceKey } from '../game/types';
import { formatNumber } from '../utils/number';

export type PanelId = 'research' | 'upgrades' | 'stats' | 'save' | 'fleet';

interface Props {
  onOpen: (panel: PanelId) => void;
  onOpenPrestige: () => void;
}

const RESOURCE_LABEL: Record<string, string> = {
  minerals: 'Minerals',
  volatiles: 'Volatiles',
  data: 'Data',
};

export default function TopBar({ onOpen, onOpenPrestige }: Props) {
  const resources = useGame((s) => s.resources);
  const probes = useGame((s) => s.probes);
  const shards = useGame((s) => s.shards);
  const { idle } = useDerived();

  const btn =
    'rounded border border-border bg-bg/60 px-2 py-1 text-xs text-muted hover:border-accent hover:text-white transition-colors';

  return (
    <header className="flex items-center gap-4 border-b border-border bg-bg/90 px-4 py-2 text-sm">
      <div className="flex flex-col leading-tight">
        <span className="font-bold tracking-[0.25em] text-accent">PROGENITOR</span>
        <span className="text-[10px] text-muted">von Neumann replication sim</span>
      </div>
      {(Object.keys(RESOURCE_LABEL) as ResourceKey[]).map((key) => (
        <div key={key} className="flex flex-col leading-tight">
          <span className="text-[10px] uppercase text-muted">{RESOURCE_LABEL[key]}</span>
          <span className="tabular-nums text-white">{formatNumber(resources[key])}</span>
        </div>
      ))}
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

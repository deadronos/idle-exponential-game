// TopBar — resources + global controls.
//
// Shows Quanta / Energy / Matter with their per-second rates, plus the
// Singularity shard count and a row of panel-toggle buttons.

import { useShallow } from 'zustand/react/shallow';
import { useGame } from '../game/state';
import { formatNumber, formatRate } from '../utils/number';
import { useDerived } from '../hooks/useDerived';
import { NumberDisplay } from './NumberDisplay';

interface Props {
  onOpen: (panel: 'prestige' | 'research' | 'stats' | 'save' | 'planets') => void;
}

export function TopBar({ onOpen }: Props) {
  const { resources, shards, planets } = useGame(
    useShallow((s) => ({ resources: s.resources, shards: s.shards, planets: s.planets })),
  );
  const { rates } = useDerived();

  return (
    <header className="panel flex w-full items-center justify-between gap-3 px-3 py-2">
      <div className="flex items-center gap-4">
        <div className="font-display text-lg tracking-widest text-accent">QUANTUM&nbsp;FOUNDRY</div>
        <div className="hidden md:flex items-center gap-1 text-xs text-muted">
          <span>Planet:</span>
          <span className="text-text">{planets.active.toUpperCase()}</span>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center gap-3 md:gap-6">
        <ResourcePill label="Quanta" color="text-quanta" value={resources.quanta} rate={rates.quanta} />
        <ResourcePill label="Energy" color="text-energy" value={resources.energy} rate={rates.energy} />
        <ResourcePill label="Matter" color="text-matter" value={resources.matter} rate={rates.matter} />
      </div>

      <div className="flex items-center gap-2">
        <div className="hidden sm:flex flex-col items-end pr-2">
          <div className="text-[10px] uppercase text-muted">Shards</div>
          <div className="numeric text-sm text-accent2">{formatNumber(shards)}</div>
        </div>
        <button className="btn" onClick={() => onOpen('planets')} title="Planets (Tab)">
          🪐
        </button>
        <button className="btn" onClick={() => onOpen('research')} title="Research (R)">
          🔬
        </button>
        <button className="btn" onClick={() => onOpen('stats')} title="Stats (E)">
          📊
        </button>
        <button className="btn" onClick={() => onOpen('save')} title="Save / Load (S)">
          💾
        </button>
        <button className="btn btn-primary" onClick={() => onOpen('prestige')} title="Prestige (P)">
          ✦ Prestige
        </button>
      </div>
    </header>
  );
}

function ResourcePill({
  label,
  color,
  value,
  rate,
}: {
  label: string;
  color: string;
  value: number;
  rate: number;
}) {
  return (
    <div className="flex flex-col items-center">
      <div className={`text-[10px] uppercase tracking-widest ${color}`}>{label}</div>
      <NumberDisplay value={value} className={color + ' text-sm md:text-base'} />
      <div className="numeric text-[10px] text-muted">{formatRate(rate)}</div>
    </div>
  );
}

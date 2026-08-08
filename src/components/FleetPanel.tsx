import { useDerived } from '../hooks/useDerived';
import { formatNumber } from '../utils/number';

interface Props {
  onSelect: (id: string) => void;
}

export default function FleetPanel({ onSelect }: Props) {
  const { bodies, deployed, idle } = useDerived();

  return (
    <div className="panel flex flex-col gap-1 p-3">
      <div className="mb-1 flex items-center justify-between text-xs uppercase tracking-wider text-muted">
        <span>Fleet</span>
        <span>
          {deployed} deployed · {idle} idle
        </span>
      </div>
      <div className="flex max-h-56 flex-col gap-1 overflow-y-auto">
        {bodies.map(({ body, working, transitCount, remaining }) => {
          const total =
            working.minerals + working.volatiles + working.data;
          return (
            <button
              key={body.id}
              className="flex items-center justify-between rounded border border-border bg-bg/40 px-2 py-1 text-left text-xs hover:border-accent"
              onClick={() => onSelect(body.id)}
            >
              <span className="text-white">{body.name}</span>
              <span className="text-muted">
                {total}W {transitCount > 0 ? `+${transitCount}T` : ''} ·{' '}
                {formatNumber(remaining.minerals)}M
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

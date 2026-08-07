import { useEffect, useMemo, useState } from 'react';
import { MUTATIONS, MUTATION_IDS } from '../game/content';
import { DIASPORA_THRESHOLD } from '../game/formulas';
import { mulberry32, pick } from '../game/rng';
import { useGame } from '../game/state';
import { useDerived } from '../hooks/useDerived';
import type { MutationId } from '../game/types';
import { formatNumber } from '../utils/number';

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function PrestigeModal({ open, onClose }: Props) {
  const seed = useGame((s) => s.seed);
  const shards = useGame((s) => s.shards);
  const lifetime = useGame((s) => s.lifetime);
  const diaspora = useGame((s) => s.diaspora);
  const { prestige } = useDerived();
  const [selected, setSelected] = useState<MutationId | null>(null);

  useEffect(() => {
    if (open) setSelected(null);
  }, [open]);

  const candidates = useMemo(() => {
    const rng = mulberry32(Math.imul(seed, 31) + shards * 17 + 1);
    const pool = [...MUTATION_IDS];
    const out: MutationId[] = [];
    while (out.length < 3 && pool.length > 0) {
      const id = pick(rng, pool);
      out.push(id);
      pool.splice(pool.indexOf(id), 1);
    }
    return out;
  }, [seed, shards]);

  if (!open) return null;

  const progress = Math.min(1, lifetime.minerals / DIASPORA_THRESHOLD);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="panel w-full max-w-lg p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1 text-sm font-semibold uppercase tracking-widest text-purple-300">
          Diaspora Protocol
        </div>
        <div className="mb-4 text-xs text-muted">
          Consume a critical mass, launch a seed probe into a new galaxy, and pick a
          permanent mutation for every future run.
        </div>

        <div className="mb-3 flex justify-between text-sm">
          <span className="text-muted">Lifetime minerals</span>
          <span className={prestige.ready ? 'text-emerald-300' : 'text-white'}>
            {formatNumber(lifetime.minerals)} / {formatNumber(DIASPORA_THRESHOLD)}
          </span>
        </div>
        <div className="mb-4 h-1.5 overflow-hidden rounded bg-bg">
          <div className="h-full bg-purple-400" style={{ width: `${progress * 100}%` }} />
        </div>

        <div className="mb-4 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded border border-border bg-bg/40 p-2">
            <div className="text-muted">New shards</div>
            <div className="text-lg text-white">{prestige.ready ? prestige.newShards : 0}</div>
          </div>
          <div className="rounded border border-border bg-bg/40 p-2">
            <div className="text-muted">Total shards</div>
            <div className="text-lg text-white">{prestige.totalShards}</div>
          </div>
          <div className="rounded border border-border bg-bg/40 p-2">
            <div className="text-muted">Multiplier</div>
            <div className="text-lg text-purple-200">{prestige.nextMult.toFixed(1)}x</div>
          </div>
        </div>

        <div className="mb-1 text-[10px] uppercase tracking-wider text-muted">
          Choose a mutation (persists forever)
        </div>
        <div className="mb-4 flex flex-col gap-1.5">
          {candidates.map((id) => {
            const m = MUTATIONS[id];
            return (
              <button
                key={id}
                className={`rounded border p-2 text-left text-xs transition-colors ${
                  selected === id
                    ? 'border-purple-400 bg-purple-500/15 text-white'
                    : 'border-border bg-bg/40 text-muted hover:border-purple-400/60'
                }`}
                onClick={() => setSelected(id)}
              >
                <span className="font-semibold text-white">{m.name}</span> — {m.description}
              </button>
            );
          })}
        </div>

        <button
          className="btn btn-primary w-full py-2"
          disabled={!prestige.ready || !selected}
          onClick={() => {
            if (selected) {
              diaspora(selected);
              onClose();
            }
          }}
        >
          {prestige.ready ? 'Seed new galaxy' : `Need ${formatNumber(DIASPORA_THRESHOLD)} lifetime minerals`}
        </button>
      </div>
    </div>
  );
}

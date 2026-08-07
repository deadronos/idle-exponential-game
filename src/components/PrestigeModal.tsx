// PrestigeModal — Singularity confirmation with math preview.

import { useDerived } from '../hooks/useDerived';
import { useGame } from '../game/state';
import { formatMult, formatNumber } from '../utils/number';
import { motion } from 'framer-motion';

interface Props {
  onClose: () => void;
}

export function PrestigeModal({ onClose }: Props) {
  const prestige = useGame((s) => s.prestige);
  const { prestige: preview } = useDerived();
  const can = preview.newShards > 0;

  const onConfirm = () => {
    if (!can) return;
    prestige();
    onClose();
  };

  return (
    <Backdrop onClose={onClose}>
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="panel w-[min(90vw,420px)] p-5"
      >
        <h2 className="font-display text-xl tracking-widest text-accent2">SINGULARITY RESET</h2>
        <p className="mt-1 text-xs text-muted">
          Sacrifice all progress for permanent <b>Singularity Shards</b>.
          Each shard gives +50% to all production — forever.
        </p>

        <div className="mt-3 rounded-md border border-border bg-bg/40 p-3 text-sm">
          <Row label="Lifetime Quanta" value={formatNumber(preview.totalShards === 0 ? 0 : Math.pow(10, preview.newShards || 0))} />
          <Row label="Shards gained" value={`+${preview.newShards}`} accent="text-accent2" />
          <Row label="Total shards after" value={formatNumber(preview.totalShards)} accent="text-accent2" />
          <Row label="New multiplier" value={formatMult(preview.nextMult)} accent="text-accent2" />
        </div>

        <p className="mt-2 text-[10px] italic text-muted">
          Formula: shards = floor(log10(lifetimeQuanta))
        </p>

        <div className="mt-4 flex gap-2">
          <button className="btn flex-1" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary flex-1" onClick={onConfirm} disabled={!can}>
            {can ? 'Collapse the Wavefunction' : 'Not enough Quanta'}
          </button>
        </div>
      </motion.div>
    </Backdrop>
  );
}

function Row({ label, value, accent = 'text-text' }: { label: string; value: string; accent?: string }) {
  return (
    <div className="flex items-center justify-between py-0.5">
      <span className="text-[11px] text-muted">{label}</span>
      <span className={`numeric text-sm ${accent}`}>{value}</span>
    </div>
  );
}

function Backdrop({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

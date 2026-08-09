import { useGame } from '../game/state';
import { useDerived } from '../hooks/useDerived';
import { formatNumber } from '../utils/number';

export default function StatsPanel() {
  const s = useGame((s) => ({
    lifetime: s.lifetime,
    stats: s.stats,
    probes: s.probes,
    run: s.run,
  }));
  const { mutationNames, mult } = useDerived();
  const playtime = Date.now() - s.stats.startedAt;

  return (
    <div className="flex flex-col gap-2 text-sm">
      <Row label="Run" value={`#${s.run + 1}`} />
      <Row label="Probes" value={formatNumber(s.probes)} />
      <Row label="Probes built" value={formatNumber(s.stats.probesBuilt)} />
      <Row label="Probes lost" value={formatNumber(s.stats.probesLost ?? 0)} />
      <Row label="Lifetime minerals" value={formatNumber(s.lifetime.minerals)} />
      <Row label="Lifetime volatiles" value={formatNumber(s.lifetime.volatiles)} />
      <Row label="Lifetime data" value={formatNumber(s.lifetime.data)} />
      <Row label="Diasporas" value={formatNumber(s.stats.diasporas)} />
      <Row label="Manual salvage" value={formatNumber(s.stats.manualClicks)} />
      <Row label="Shard multiplier" value={`${mult.shardMult.toFixed(2)}x`} />
      <Row label="Playtime" value={formatPlaytime(playtime)} />
      {mutationNames.length > 0 && (
        <div className="mt-1 border-t border-border pt-2 text-xs text-muted">
          <div className="mb-1 uppercase tracking-wider">Mutations</div>
          {mutationNames.join(' · ')}
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border/50 pb-1">
      <span className="text-muted">{label}</span>
      <span className="text-white">{value}</span>
    </div>
  );
}

function formatPlaytime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${m % 60}m` : m > 0 ? `${m}m ${s % 60}s` : `${s}s`;
}

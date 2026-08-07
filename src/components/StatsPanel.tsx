// StatsPanel — per-spec: total gain rate, time to next building, lifetime,
// prestige preview, and miscellaneous counters.

import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGame } from '../game/state';
import { useDerived } from '../hooks/useDerived';
import { formatDuration, formatNumber, formatRate, formatMult } from '../utils/number';
import { motion, AnimatePresence } from 'framer-motion';

interface Props {
  onClose: () => void;
}

export function StatsPanel({ onClose }: Props) {
  const { resources, lifetime, stats, buildings, upgrades, research, shards } = useGame(
    useShallow((s) => ({
      resources: s.resources,
      lifetime: s.lifetime,
      stats: s.stats,
      buildings: s.buildings,
      upgrades: s.upgrades,
      research: s.research,
      shards: s.shards,
    })),
  );
  const { rates, multipliers, prestige, cheapestAffordable } = useDerived();

  // Live "seconds played" tick.
  const [, force] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => force((x) => x + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const totalBuildings = (Object.values(buildings) as Array<{ owned: number }>).reduce(
    (a, b) => a + b.owned,
    0,
  );
  const totalUpgrades = (Object.values(upgrades) as Array<true | undefined>).filter(Boolean).length;
  const totalResearch = Object.keys(research.purchased).length;
  const totalRate = (rates.quanta ?? 0) + (rates.energy ?? 0) + (rates.matter ?? 0);

  const secondsPlayed = Math.floor((Date.now() - stats.startedAt) / 1000);

  return (
    <div className="panel flex h-full flex-col p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-display text-lg tracking-widest text-accent">STATISTICS</h2>
        <button className="btn" onClick={onClose}>Close (Esc)</button>
      </div>
      <div className="grid flex-1 grid-cols-1 gap-2 overflow-y-auto pr-1 md:grid-cols-2">
        <StatCard title="Combined production" value={formatRate(totalRate)} accent="text-accent" />
        <StatCard
          title="Time to next building"
          value={
            cheapestAffordable
              ? cheapestAffordable.seconds === 0
                ? 'Affordable now'
                : formatDuration(cheapestAffordable.seconds)
              : '—'
          }
          sub={cheapestAffordable ? `→ ${cheapestAffordable.id}` : 'Earn more Quanta'}
          accent="text-quanta"
        />
        <StatCard title="Quanta / sec" value={formatRate(rates.quanta)} accent="text-quanta" />
        <StatCard title="Energy / sec" value={formatRate(rates.energy)} accent="text-energy" />
        <StatCard title="Matter / sec" value={formatRate(rates.matter)} accent="text-matter" />

        <StatCard title="Resources on hand" value={formatNumber(resources.quanta + resources.energy + resources.matter)} sub="Quanta + Energy + Matter" />
        <StatCard title="Lifetime Quanta" value={formatNumber(lifetime.quanta)} accent="text-quanta" />
        <StatCard title="Lifetime Energy" value={formatNumber(lifetime.energy)} accent="text-energy" />
        <StatCard title="Lifetime Matter" value={formatNumber(lifetime.matter)} accent="text-matter" />

        <StatCard
          title="Buildings owned"
          value={formatNumber(totalBuildings)}
          sub={`${totalUpgrades} upgrades · ${totalResearch} research`}
        />
        <StatCard title="Manual clicks" value={formatNumber(stats.manualClicks)} />
        <StatCard title="Time played" value={formatDuration(secondsPlayed)} />

        <StatCard title="Shard multiplier" value={formatMult(multipliers.shardMult)} accent="text-accent2" />
        <StatCard title="Cost discount" value={formatMult(1 - multipliers.costDiscount)} accent="text-good" sub="effective" />
        <StatCard
          title="Next prestige"
          value={`+${prestige.newShards} shards`}
          sub={`Multi → ${formatMult(prestige.nextMult)}`}
          accent="text-accent2"
        />
        <StatCard title="Total shards" value={formatNumber(shards)} accent="text-accent2" />
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  sub,
  accent = 'text-text',
}: {
  title: string;
  value: string;
  sub?: string;
  accent?: string;
}) {
  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-md border border-border bg-bg/40 p-2"
      >
        <div className="text-[10px] uppercase tracking-widest text-muted">{title}</div>
        <div className={`numeric mt-0.5 text-base ${accent}`}>{value}</div>
        {sub && <div className="text-[10px] text-muted">{sub}</div>}
      </motion.div>
    </AnimatePresence>
  );
}

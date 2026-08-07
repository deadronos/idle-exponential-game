// BuildingCard — single building in the left panel.
//
// Tooltip surfaces: cost of next unit, per-second output, ROI seconds.
// Buy buttons for x1, x10, x100 (always available) plus Max (compute by
// affordability). The "hotkey" hint shows the keyboard shortcut.

import { memo, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { BUILDING_ORDER, BUILDINGS } from '../game/buildings';
import { buildingCost, computeMultipliers } from '../game/formulas';
import { useGame } from '../game/state';
import { PLANETS } from '../game/planets';
import { formatDuration, formatNumber } from '../utils/number';
import type { BuildingId, SaveShape } from '../game/types';
import { useShallow } from 'zustand/react/shallow';

const BUY_OPTIONS = [1, 10, 100] as const;
type BuyAmount = (typeof BUY_OPTIONS)[number] | 'max';

interface Props {
  id: BuildingId;
  index: number;
  onHover: (id: BuildingId | null) => void;
  isHovered: boolean;
}

export const BuildingCard = memo(function BuildingCard({ id, onHover, isHovered }: Props) {
  const def = BUILDINGS[id];
  const { resources, buildings, planets, upgrades, research, shards, lifetime } = useGame(
    useShallow((s: SaveShape) => ({
      resources: s.resources,
      buildings: s.buildings,
      planets: s.planets,
      upgrades: s.upgrades,
      research: s.research,
      shards: s.shards,
      lifetime: s.lifetime,
    })),
  );
  const buyBuilding = useGame((s) => s.buyBuilding);
  const owned = buildings[id].owned;
  const planet = PLANETS[planets.active];

  const mult = useMemo(
    () =>
      computeMultipliers({
        version: 0,
        resources,
        lifetime,
        buildings,
        upgrades,
        research,
        planets,
        shards,
        lastTick: 0,
        lastSave: 0,
        stats: { manualClicks: 0, totalPurchased: 0, startedAt: 0 },
      } as SaveShape),
    [resources, lifetime, buildings, upgrades, research, planets, shards],
  );

  const cost = useMemo(
    () => buildingCost(def.baseCost, owned, def.growth, mult.costDiscount, planet.costMultiplier),
    [def.baseCost, def.growth, owned, mult.costDiscount, planet.costMultiplier],
  );

  const [buyMode, setBuyMode] = useState<BuyAmount>(1);
  const bulk = useMemo(() => {
    if (buyMode === 'max') {
      // Greedy: keep buying while we can afford.
      let n = 0;
      let sum = 0;
      let q = resources.quanta;
      while (n < 100_000) {
        const c = buildingCost(def.baseCost, owned + n, def.growth, mult.costDiscount, planet.costMultiplier);
        if (!Number.isFinite(c) || c <= 0) break;
        if (sum + c > q) break;
        sum += c;
        n++;
      }
      return n;
    }
    return buyMode;
  }, [buyMode, def.baseCost, def.growth, owned, mult.costDiscount, planet.costMultiplier, resources.quanta]);

  const bulkCost = useMemo(() => {
    let total = 0;
    for (let i = 0; i < bulk; i++) {
      total += buildingCost(def.baseCost, owned + i, def.growth, mult.costDiscount, planet.costMultiplier);
    }
    return total;
  }, [bulk, def.baseCost, def.growth, owned, mult.costDiscount, planet.costMultiplier]);

  const canAfford = resources.quanta >= bulkCost;
  const perSec = useMemo(() => {
    const out: Record<string, number> = {};
    // Marginal gain from one more building:
    for (const [res, v] of Object.entries(def.baseProduction)) {
      if (!v) continue;
      const next =
        v * (owned + 1) * mult.building[id] *
        mult.resource[res as 'quanta' | 'energy' | 'matter'] *
        mult.global * mult.shardMult -
        v * owned * mult.building[id] *
        mult.resource[res as 'quanta' | 'energy' | 'matter'] *
        mult.global * mult.shardMult;
      out[res] = next;
    }
    return out;
  }, [def.baseProduction, owned, mult, id]);

  const roiSeconds = (() => {
    const qPerSec = (perSec.quanta ?? 0) * (bulk || 1);
    if (qPerSec <= 0) return Infinity;
    return bulkCost / qPerSec;
  })();

  const hotkey = BUILDING_ORDER.indexOf(id) + 1;

  return (
    <motion.div
      onMouseEnter={() => onHover(id)}
      onMouseLeave={() => onHover(null)}
      className={`panel relative cursor-default p-3 transition ${
        isHovered ? 'shadow-glow' : ''
      }`}
      style={{ borderColor: isHovered ? def.color : undefined }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <div
              className="h-2.5 w-2.5 rounded-sm"
              style={{ background: def.color, boxShadow: `0 0 8px ${def.color}` }}
            />
            <div className="font-display text-sm tracking-wide">{def.name}</div>
            <div className="text-[10px] text-muted">[Press {hotkey}]</div>
          </div>
          <div className="mt-0.5 text-[11px] leading-snug text-muted">{def.description}</div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase text-muted">Owned</div>
          <div className="numeric text-base text-text">{formatNumber(owned)}</div>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-1 text-[10px] text-muted">
        {Object.entries(def.baseProduction).map(([res]) => (
          <div key={res} className="flex flex-col items-center rounded bg-bg/40 py-0.5">
            <span className="uppercase tracking-widest text-[9px]">{res}</span>
            <span className="numeric text-text">+{formatNumber((perSec[res] ?? 0))}/s</span>
          </div>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px]">
        <div>
          <div className="text-muted">Next cost</div>
          <div className="numeric text-quanta">{formatNumber(cost)}</div>
        </div>
        <div className="text-right">
          <div className="text-muted">ROI ({bulk > 1 ? 'x' + bulk : '1'})</div>
          <div className="numeric text-text">{formatDuration(roiSeconds)}</div>
        </div>
      </div>

      <div className="mt-2 flex items-center gap-1">
        {BUY_OPTIONS.map((n) => (
          <button
            key={n}
            className={`btn flex-1 ${buyMode === n ? 'btn-primary' : ''}`}
            onClick={() => setBuyMode(n)}
          >
            x{n}
          </button>
        ))}
        <button
          className={`btn flex-1 ${buyMode === 'max' ? 'btn-primary' : ''}`}
          onClick={() => setBuyMode('max')}
        >
          Max
        </button>
      </div>

      <button
        className="btn btn-primary mt-2 w-full"
        disabled={!canAfford || bulk === 0}
        onClick={() => buyBuilding(id, bulk)}
        title={`Spend ${formatNumber(bulkCost)} Quanta`}
      >
        Buy ×{bulk} — {formatNumber(bulkCost)}
      </button>
    </motion.div>
  );
});

// --- Building list -----------------------------------------------------------

interface ListProps {
  hoveredId: BuildingId | null;
  setHoveredId: (id: BuildingId | null) => void;
}

export function BuildingList({ hoveredId, setHoveredId }: ListProps) {
  return (
    <div className="flex flex-col gap-2">
      {BUILDING_ORDER.map((id, i) => (
        <BuildingCard key={id} id={id} index={i} onHover={setHoveredId} isHovered={hoveredId === id} />
      ))}
    </div>
  );
}

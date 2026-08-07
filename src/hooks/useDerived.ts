// useDerived — derived game state for components.
//
// The store holds the canonical save; this hook folds the saved data through
// the formula layer so components get per-second rates, current multipliers,
// and other "live" views without re-computing everywhere.

import { useShallow } from 'zustand/react/shallow';
import { useGame } from '../game/state';
import {
  buildingCost,
  buildingOutput,
  computeMultipliers,
  prestigePreview,
  totalProduction,
} from '../game/formulas';
import { BUILDINGS, BUILDING_ORDER } from '../game/buildings';
import { PLANETS } from '../game/planets';
import type { BuildingId, Multipliers, ResourceKey, SaveShape } from '../game/types';

export interface DerivedState {
  multipliers: Multipliers;
  rates: Record<ResourceKey, number>;
  perBuilding: Record<BuildingId, { total: number; perSec: Record<ResourceKey, number> }>;
  prestige: ReturnType<typeof prestigePreview>;
  /** Time to next affordable purchase across all buildings. */
  cheapestAffordable: { id: BuildingId; seconds: number; cost: number } | null;
}

export function useDerived(): DerivedState {
  const { resources, buildings, upgrades, research, planets, shards, lifetime } = useGame(
    useShallow((s: SaveShape & { tick: unknown; manualClick: unknown }) => ({
      resources: s.resources,
      buildings: s.buildings,
      upgrades: s.upgrades,
      research: s.research,
      planets: s.planets,
      shards: s.shards,
      lifetime: s.lifetime,
    })),
  );

  const saveLike = {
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
  } as unknown as SaveShape;

  const mult = computeMultipliers(saveLike);
  const rates = totalProduction(buildings, mult);
  const planet = PLANETS[planets.active];

  const perBuilding = {} as DerivedState['perBuilding'];
  BUILDING_ORDER.forEach((id) => {
    const def = BUILDINGS[id];
    const owned = buildings[id].owned;
    const out = buildingOutput(id, owned, mult);
    let cost = 0;
    if (owned >= 0) {
      cost = buildingCost(def.baseCost, owned, def.growth, mult.costDiscount, planet.costMultiplier);
    }
    perBuilding[id] = { total: cost, perSec: out as Record<ResourceKey, number> };
  });

  // Cheapest affordable (or soon-affordable) building.
  let cheapest: { id: BuildingId; seconds: number; cost: number } | null = null;
  const qRate = rates.quanta;
  BUILDING_ORDER.forEach((id) => {
    const cost = perBuilding[id].total;
    if (cost <= resources.quanta) {
      if (!cheapest || cost < cheapest.cost) cheapest = { id, seconds: 0, cost };
    } else if (qRate > 0) {
      const sec = (cost - resources.quanta) / qRate;
      if (!cheapest || sec < cheapest.seconds) cheapest = { id, seconds: sec, cost };
    }
  });

  return {
    multipliers: mult,
    rates,
    perBuilding,
    prestige: prestigePreview(saveLike),
    cheapestAffordable: cheapest,
  };
}

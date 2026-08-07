// PlanetView — colonization panel.
// Lists all planets, shows their cost / biome bonus, and lets the player
// colonize a new one or switch the active planet.

import { useShallow } from 'zustand/react/shallow';
import { motion } from 'framer-motion';
import { useGame } from '../game/state';
import { PLANET_ORDER, PLANETS } from '../game/planets';
import { formatNumber } from '../utils/number';
import type { SaveShape } from '../game/types';

interface Props {
  onClose: () => void;
}

export function PlanetView({ onClose }: Props) {
  const { resources, planets } = useGame(
    useShallow((s: SaveShape) => ({ resources: s.resources, planets: s.planets })),
  );
  const colonize = useGame((s) => s.colonizePlanet);
  const setActive = useGame((s) => s.setActivePlanet);

  return (
    <div className="panel flex h-full flex-col p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-display text-lg tracking-widest text-accent">PLANETS</h2>
        <button className="btn" onClick={onClose}>Close (Esc)</button>
      </div>
      <p className="text-xs text-muted">
        Each new world offers a permanent production multiplier — but the trip isn't free.
        Switch freely between colonized planets; their effects stack additively.
      </p>
      <div className="mt-3 grid flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 md:grid-cols-2 lg:grid-cols-3">
        {PLANET_ORDER.map((id) => {
          const def = PLANETS[id];
          const isOwned = !!planets.colonized[id];
          const isActive = planets.active === id;
          const canAfford = resources.quanta >= def.cost;
          return (
            <motion.div
              key={id}
              whileHover={{ y: -1 }}
              className={`rounded-md border p-3 transition ${
                isActive ? 'border-accent shadow-glow' : 'border-border'
              }`}
            >
              <div className="flex items-center gap-2">
                <div
                  className="h-3 w-3 rounded-full"
                  style={{ background: def.palette.accent, boxShadow: `0 0 12px ${def.palette.accent}` }}
                />
                <div className="font-display text-sm" style={{ color: def.palette.accent }}>
                  {def.name.toUpperCase()}
                </div>
              </div>
              <div className="mt-1 text-[11px] italic text-muted">{def.description}</div>
              <div className="mt-2 grid grid-cols-3 gap-1 text-[10px] text-muted">
                {Object.entries(def.productionMultiplier).map(([k, v]) => (
                  <div key={k} className="rounded bg-bg/40 px-1 py-0.5 text-center">
                    <span className="uppercase tracking-widest">{k}</span>
                    <div className="numeric text-text">×{v}</div>
                  </div>
                ))}
                {def.costMultiplier !== 1 && (
                  <div className="rounded bg-bg/40 px-1 py-0.5 text-center">
                    <span className="uppercase tracking-widest">cost</span>
                    <div className="numeric text-energy">×{def.costMultiplier}</div>
                  </div>
                )}
              </div>
              <div className="mt-2 text-[10px] text-muted">Cost: {def.cost === 0 ? 'free' : formatNumber(def.cost)}</div>
              <div className="mt-2 flex gap-1">
                {isOwned ? (
                  <button
                    className={`btn w-full ${isActive ? 'btn-primary' : ''}`}
                    onClick={() => setActive(id)}
                  >
                    {isActive ? 'Active' : 'Switch to'}
                  </button>
                ) : (
                  <button
                    className="btn btn-primary w-full"
                    disabled={!canAfford}
                    onClick={() => colonize(id)}
                  >
                    {canAfford ? 'Colonize' : 'Locked'}
                  </button>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

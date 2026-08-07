// UpgradesPanel — one-shot upgrades list in the left rail.

import { useShallow } from 'zustand/react/shallow';
import { motion } from 'framer-motion';
import { UPGRADES, UPGRADE_ORDER } from '../game/upgrades';
import { useGame } from '../game/state';
import { formatNumber } from '../utils/number';
import type { SaveShape } from '../game/types';

export function UpgradesPanel() {
  const { resources, upgrades } = useGame(
    useShallow((s: SaveShape) => ({ resources: s.resources, upgrades: s.upgrades })),
  );
  const buyUpgrade = useGame((s) => s.buyUpgrade);

  return (
    <div className="flex flex-col gap-2">
      {UPGRADE_ORDER.map((id) => {
        const def = UPGRADES[id];
        const owned = !!upgrades[id];
        const canAfford = resources.quanta >= def.cost;
        return (
          <motion.div
            key={id}
            whileHover={{ y: -1 }}
            className={`rounded-md border p-2 text-xs transition ${
              owned ? 'border-good/60 bg-good/5' : 'border-border bg-panel2'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-text">{def.name}</div>
              <div className={`numeric text-[10px] ${owned ? 'text-good' : canAfford ? 'text-quanta' : 'text-bad'}`}>
                {owned ? '✓ Owned' : formatNumber(def.cost)}
              </div>
            </div>
            <div className="mt-0.5 text-[10px] leading-snug text-muted">{def.description}</div>
            <button
              className="btn btn-primary mt-1 w-full"
              disabled={owned || !canAfford}
              onClick={() => buyUpgrade(id)}
            >
              {owned ? 'Installed' : 'Install'}
            </button>
          </motion.div>
        );
      })}
    </div>
  );
}

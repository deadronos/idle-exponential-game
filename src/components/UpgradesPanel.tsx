import { UPGRADES, UPGRADE_ORDER } from '../game/content';
import { useGame } from '../game/state';
import { formatNumber } from '../utils/number';

function effectLabel(
  effect: (typeof UPGRADES)[keyof typeof UPGRADES]['effect'],
): string {
  switch (effect.kind) {
    case 'extractionMultiplier':
      return `+${Math.round((effect.value - 1) * 100)}% ${effect.target} extraction`;
    case 'travelSpeed':
      return `+${Math.round((effect.value - 1) * 100)}% travel speed`;
    case 'fuelEfficiency':
      return `-${Math.round((1 - effect.value) * 100)}% fuel use`;
    case 'buildSpeed':
      return `+${Math.round((effect.value - 1) * 100)}% build speed`;
    case 'volatileCap':
      return `Volatile depot cap → ${effect.value.toLocaleString()}`;
  }
}

export default function UpgradesPanel() {
  const upgrades = useGame((s) => s.upgrades);
  const resources = useGame((s) => s.resources);
  const buyUpgrade = useGame((s) => s.buyUpgrade);

  return (
    <div className="flex flex-col gap-2">
      {UPGRADE_ORDER.map((id) => {
        const def = UPGRADES[id];
        const owned = !!upgrades[id];
        const affordable = Object.entries(def.cost).every(
          ([res, cost]) => (resources[res as keyof typeof resources] ?? 0) >= (cost ?? 0),
        );
        return (
          <div key={id} className="rounded border border-border bg-bg/40 p-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm text-white">{def.name}</div>
                <div className="text-[11px] text-muted">{effectLabel(def.effect)}</div>
              </div>
              <button
                className={`rounded border px-2 py-1 text-xs ${
                  owned
                    ? 'border-emerald-500/40 text-emerald-300'
                    : affordable
                      ? 'border-accent text-accent hover:bg-accent/10'
                      : 'border-border text-muted'
                }`}
                disabled={owned || !affordable}
                onClick={() => buyUpgrade(id)}
              >
                {owned
                  ? 'Owned'
                  : Object.entries(def.cost)
                      .map(([res, cost]) => `${formatNumber(cost ?? 0)} ${res}`)
                      .join(' · ')}
              </button>
            </div>
            <div className="mt-1 text-[11px] text-muted">{def.description}</div>
          </div>
        );
      })}
    </div>
  );
}

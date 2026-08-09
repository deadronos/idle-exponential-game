import { RESEARCH_BY_BRANCH } from '../game/content';
import { useGame } from '../game/state';
import type { ResearchEffect } from '../game/types';
import { formatNumber } from '../utils/number';

const BRANCH_COLOR: Record<string, string> = {
  metallurgy: '#c08457',
  propulsion: '#7dd3fc',
  automation: '#4ade80',
};

function effectLabel(effect: ResearchEffect): string {
  switch (effect.kind) {
    case 'extractionMultiplier':
      return `+${Math.round((effect.value - 1) * 100)}% ${effect.target} extraction`;
    case 'travelSpeed':
      return `+${Math.round((effect.value - 1) * 100)}% travel speed`;
    case 'fuelEfficiency':
      return `-${Math.round((1 - effect.value) * 100)}% fuel use`;
    case 'buildSpeed':
      return `+${Math.round((effect.value - 1) * 100)}% build speed`;
    case 'hazardResist':
      return `+${Math.round(effect.value * 100)}% hazard resistance`;
    case 'globalExtraction':
      return `+${Math.round((effect.value - 1) * 100)}% all extraction`;
    case 'unlockAutoAssign':
      return 'Unlocks auto-assign';
    case 'unlockRefinery':
      return 'Unlocks the mineral-to-volatile refinery';
  }
}

export default function ResearchPanel() {
  const research = useGame((s) => s.research);
  const resources = useGame((s) => s.resources);
  const buyResearch = useGame((s) => s.buyResearch);

  return (
    <div className="flex flex-col gap-4">
      {Object.entries(RESEARCH_BY_BRANCH).map(([branch, nodes]) => {
        const color = BRANCH_COLOR[branch] ?? '#fff';
        const sorted = [...nodes].sort((a, b) => a.tier - b.tier);
        return (
          <div key={branch}>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color }}>
              {branch}
            </div>
            <div className="flex flex-col gap-1.5">
              {sorted.map((node) => {
                const owned = !!research[node.id];
                const prereqsMet = node.requires.every((r) => !!research[r]);
                const affordable = Object.entries(node.cost).every(
                  ([res, cost]) => (resources[res as keyof typeof resources] ?? 0) >= (cost ?? 0),
                );
                return (
                  <div
                    key={node.id}
                    className={`rounded border p-2 ${
                      owned
                        ? 'border-emerald-500/30 bg-emerald-500/5'
                        : prereqsMet
                          ? 'border-border bg-bg/40'
                          : 'border-border/50 bg-bg/20 opacity-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm text-white">
                          {node.name} <span className="text-[10px] text-muted">T{node.tier}</span>
                        </div>
                        <div className="text-[11px]" style={{ color }}>
                          {effectLabel(node.effect)}
                        </div>
                      </div>
                      <button
                        className="btn text-xs"
                        disabled={owned || !prereqsMet || !affordable}
                        onClick={() => buyResearch(node.id)}
                      >
                        {owned
                          ? 'Done'
                          : Object.entries(node.cost)
                              .map(([res, cost]) => `${formatNumber(cost ?? 0)}${res[0]}`)
                              .join(' ')}
                      </button>
                    </div>
                    <div className="mt-0.5 text-[10px] text-muted">{node.description}</div>
                    {!prereqsMet && (
                      <div className="mt-0.5 text-[10px] text-rose-300">
                        Requires {node.requires.map((r) => r.split('.')[1]).join(', ')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import BodyPanel from './components/BodyPanel';
import EventLog from './components/EventLog';
import FleetPanel from './components/FleetPanel';
import FoundryCard from './components/FoundryCard';
import PrestigeModal from './components/PrestigeModal';
import ResearchPanel from './components/ResearchPanel';
import SaveLoad from './components/SaveLoad';
import StatsPanel from './components/StatsPanel';
import SystemMap from './components/SystemMap';
import TopBar, { type PanelId } from './components/TopBar';
import UpgradesPanel from './components/UpgradesPanel';
import { useGame } from './game/state';
import { useDerived } from './hooks/useDerived';
import { useGameLoop } from './hooks/useGameLoop';
import {
  useKeyboardShortcuts,
  type ShortcutAction,
} from './hooks/useKeyboardShortcuts';
import { formatNumber } from './utils/number';

export default function App() {
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [prestigeOpen, setPrestigeOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const { bootReport, clearBootReport } = useGameLoop();
  const { rates, mult } = useDerived();
  const manualClick = useGame((s) => s.manualClick);
  const buyProbe = useGame((s) => s.buyProbe);

  const salvage = useCallback(() => {
    const amount = Math.max(1, rates.minerals * 0.05 * mult.shardMult * mult.global);
    manualClick(amount);
  }, [rates.minerals, mult, manualClick]);

  const onShortcut = useCallback(
    (action: ShortcutAction) => {
      switch (action) {
        case 'open:research':
          setPanel('research');
          break;
        case 'open:upgrades':
          setPanel('upgrades');
          break;
        case 'open:stats':
          setPanel('stats');
          break;
        case 'open:save':
          setPanel('save');
          break;
        case 'open:prestige':
          setPrestigeOpen(true);
          break;
        case 'buy:probe':
          buyProbe();
          break;
        case 'salvage':
          salvage();
          break;
        case 'close':
          setPanel(null);
          setPrestigeOpen(false);
          setSelected(null);
          break;
      }
    },
    [buyProbe, salvage],
  );

  useKeyboardShortcuts(onShortcut);

  useEffect(() => {
    if (!bootReport) return;
    const t = window.setTimeout(clearBootReport, 12_000);
    return () => window.clearTimeout(t);
  }, [bootReport, clearBootReport]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-bg text-text">
      <TopBar onOpen={setPanel} onOpenPrestige={() => setPrestigeOpen(true)} />

      <main className="flex flex-1 gap-2 overflow-hidden p-2">
        <section className="panel relative flex-1 overflow-hidden">
          <SystemMap
            selectedId={selected}
            onSelect={setSelected}
            onSalvage={salvage}
          />

          {bootReport && bootReport.cappedMs > 0 && (
            <div className="absolute left-1/2 top-4 w-max max-w-lg -translate-x-1/2 rounded border border-accent/40 bg-panel/95 px-4 py-2 text-xs shadow-xl">
              Welcome back — while you were gone the swarm harvested{' '}
              <span className="text-white">{formatNumber(bootReport.gains.minerals)}</span> minerals,{' '}
              <span className="text-white">{formatNumber(bootReport.gains.volatiles)}</span> volatiles, and{' '}
              <span className="text-white">{formatNumber(bootReport.gains.data)}</span> data.
              <button className="ml-2 text-muted hover:text-white" onClick={clearBootReport}>
                ✕
              </button>
            </div>
          )}

          {selected && (
            <BodyPanel bodyId={selected} onClose={() => setSelected(null)} />
          )}
        </section>

        <aside className="flex w-80 flex-col gap-2 overflow-y-auto">
          <FoundryCard />
          <FleetPanel
            onSelect={(id) => {
              setSelected(id);
              setPanel(null);
            }}
          />
          <div className="panel p-3 text-[11px] leading-relaxed text-muted">
            <div className="mb-1 text-xs text-white">The swarm never stops replicating.</div>
            Send probes to mine <span className="text-white">minerals</span>, harvest{' '}
            <span className="text-white">volatiles</span> (fuel), and decode{' '}
            <span className="text-white">data</span>. Worlds are finite — when a body is
            depleted, expand. Fabricate probes with <span className="text-white">1</span>,
            research with <span className="text-white">R</span>, and eventually trigger the{' '}
            <span className="text-purple-300">Diaspora</span> with <span className="text-white">P</span>.
          </div>
        </aside>
      </main>

      <EventLog />

      {panel && (
        <PanelOverlay
          panel={panel}
          onClose={() => setPanel(null)}
          onSelectBody={(id) => {
            setSelected(id);
            setPanel(null);
          }}
        />
      )}
      <PrestigeModal open={prestigeOpen} onClose={() => setPrestigeOpen(false)} />
    </div>
  );
}

function PanelOverlay({
  panel,
  onClose,
  onSelectBody,
}: {
  panel: PanelId;
  onClose: () => void;
  onSelectBody: (id: string) => void;
}) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="panel max-h-[80vh] w-full max-w-xl overflow-y-auto p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-semibold uppercase tracking-widest text-accent">
            {panel}
          </span>
          <button className="btn" onClick={onClose}>
            Esc
          </button>
        </div>
        {panel === 'research' && <ResearchPanel />}
        {panel === 'upgrades' && <UpgradesPanel />}
        {panel === 'stats' && <StatsPanel />}
        {panel === 'save' && <SaveLoad />}
        {panel === 'fleet' && <FleetPanel onSelect={onSelectBody} />}
      </div>
    </div>
  );
}

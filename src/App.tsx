// Quantum Foundry — app shell.
//
// Layout:
//   ┌──────────────────── TopBar ────────────────────┐
//   │ LeftPanel │       R3F Scene        │ RightPanel│
//   │ buildings │   (manual click area)  │ research  │
//   │ upgrades  │                         │ planets   │
//   │ stats     │                         │ save/load │
//   └─────────────────────────────────────────────────┘
//
// On boot we apply offline progress and show a "Welcome back" toast.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { TopBar } from './components/TopBar';
import { BuildingList } from './components/BuildingCard';
import { ResearchTree } from './components/ResearchTree';
import { PlanetView } from './components/PlanetView';
import { StatsPanel } from './components/StatsPanel';
import { SaveLoad } from './components/SaveLoad';
import { PrestigeModal } from './components/PrestigeModal';
import { ManualClickArea, type ClickFloater } from './components/ManualClickArea';
import { FactoryScene } from './scene/FactoryScene';
import { UpgradesPanel } from './components/UpgradesPanel';
import { useGameLoop } from './hooks/useGameLoop';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useDerived } from './hooks/useDerived';
import { useGame } from './game/state';
import type { BuildingId } from './game/types';
import { formatDuration, formatNumber } from './utils/number';

type Panel = 'research' | 'stats' | 'save' | 'planets';

let nextFloaterId = 1;

export default function App() {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [prestigeOpen, setPrestigeOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<BuildingId | null>(null);
  const { bootReport, clearBootReport } = useGameLoop();
  const [bootVisible, setBootVisible] = useState(true);

  // Click-to-mine is handled at the section level (not on the canvas) so the
  // click always lands on a stable DOM target regardless of R3F stacking.
  const [floaters, setFloaters] = useState<ClickFloater[]>([]);
  const sectionRef = useRef<HTMLElement | null>(null);
  const manualClick = useGame((s) => s.manualClick);
  const { multipliers, rates } = useDerived();

  // Dismiss the boot toast after 6s.
  useEffect(() => {
    if (!bootReport) return;
    const id = window.setTimeout(() => {
      setBootVisible(false);
      clearBootReport();
    }, 6000);
    return () => window.clearTimeout(id);
  }, [bootReport, clearBootReport]);

  const onShortcut = useCallback((action: string) => {
    if (action === 'open:prestige') setPrestigeOpen(true);
    else if (action === 'open:research') setPanel('research');
    else if (action === 'open:stats') setPanel('stats');
    else if (action === 'open:save') setPanel('save');
    else setPanel((p) => p);
  }, []);
  useKeyboardShortcuts(onShortcut);

  // Esc closes any open panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPanel(null);
        setPrestigeOpen(false);
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        setPanel((p) => (p === 'planets' ? null : 'planets'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openPanel = (p: 'prestige' | 'research' | 'stats' | 'save' | 'planets') => {
    if (p === 'prestige') setPrestigeOpen(true);
    else setPanel(p);
  };

  const onSceneClick = (e: React.MouseEvent<HTMLElement>) => {
    // Clicks on HUD text and floater texts are pointer-events-none so they
    // pass through here. Every other click on the section (canvas pixels,
    // empty space) bubbles up and mines. We use currentTarget's rect so the
    // floater spawns relative to the section, not the deepest child.
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    // Click reward scales with current Quanta/sec so clicks stay meaningful
    // even late in the game. Always at least 1.
    const base = (rates.quanta ?? 0) * 0.05 + 1;
    const amount = Math.max(1, base * multipliers.shardMult * multipliers.global);
    manualClick(amount);
    setFloaters((arr) => [
      ...arr.slice(-12),
      { id: nextFloaterId++, x, y, text: '+' + formatNumber(amount) },
    ]);
  };

  const expireFloater = useCallback((id: number) => {
    setFloaters((arr) => arr.filter((f) => f.id !== id));
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden">
      <TopBar onOpen={openPanel} />

      <main className="flex flex-1 gap-2 overflow-hidden p-2">
        {/* Left: buildings + upgrades */}
        <aside className="panel flex w-[320px] flex-col gap-2 overflow-y-auto p-2 md:w-[360px]">
          <SectionTitle>Buildings</SectionTitle>
          <BuildingList hoveredId={hoveredId} setHoveredId={setHoveredId} />
          <SectionTitle>Upgrades</SectionTitle>
          <UpgradesPanel />
          <SectionTitle>Hotkeys</SectionTitle>
          <div className="rounded-md border border-border bg-bg/40 p-2 text-[10px] leading-relaxed text-muted">
            <div>1 – 4 : Buy 1 of each building</div>
            <div>Space : Manual click (Quanta)</div>
            <div>R : Research · E : Stats · S : Save</div>
            <div>P : Prestige · Tab : Planets</div>
            <div>Esc : Close panel</div>
          </div>
        </aside>

        {/* Center: R3F scene + manual click overlay. The section itself is
            the click target so events land on a stable DOM target no matter
            what R3F's canvas does to event propagation. */}
        <section
          ref={sectionRef}
          onClick={onSceneClick}
          className="relative flex-1 cursor-crosshair overflow-hidden rounded-md border border-border"
        >
          <FactoryScene hoveredId={hoveredId} />
          <ManualClickArea floaters={floaters} onExpire={expireFloater} />
          {/* Top-left HUD */}
          <div className="pointer-events-none absolute left-2 top-2 z-10 flex flex-col gap-1 text-[10px] text-muted">
            <div>Click anywhere on the planet to mine Quanta.</div>
            <div>Buildings pulse faster as production scales.</div>
          </div>
        </section>

        {/* Right: panel area */}
        <aside className="panel hidden w-[360px] flex-col overflow-hidden p-2 lg:flex">
          {panel === null && (
            <div className="flex h-full items-center justify-center text-center text-xs text-muted">
              <div>
                <div className="font-display text-base tracking-widest text-text">SYSTEM READY</div>
                <p className="mt-2 max-w-[260px]">
                  Open a panel from the top right to manage research, planets, statistics, or save data.
                </p>
                <p className="mt-3 text-[10px] italic">
                  Or just click your planet and watch the foundry grow.
                </p>
              </div>
            </div>
          )}
          {panel === 'research' && <ResearchTree onClose={() => setPanel(null)} />}
          {panel === 'stats' && <StatsPanel onClose={() => setPanel(null)} />}
          {panel === 'save' && <SaveLoad onClose={() => setPanel(null)} />}
          {panel === 'planets' && <PlanetView onClose={() => setPanel(null)} />}
        </aside>
      </main>

      <AnimatePresence>
        {prestigeOpen && <PrestigeModal onClose={() => setPrestigeOpen(false)} />}
      </AnimatePresence>

      <AnimatePresence>
        {bootVisible && bootReport && bootReport.cappedMs > 0 && (
          <motion.div
            initial={{ y: -40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -40, opacity: 0 }}
            className="pointer-events-none fixed left-1/2 top-20 z-40 -translate-x-1/2"
          >
            <div className="panel px-4 py-2 text-center text-xs">
              <div className="font-display text-sm tracking-widest text-accent">WELCOME BACK</div>
              <div className="mt-1 text-muted">
                Your factory produced{' '}
                <span className="numeric text-quanta">+{formatNumber(bootReport.gains.quanta)} Quanta</span>{' '}
                while you were away ({formatDuration(bootReport.cappedMs / 1000)}, capped at 24h).
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-1 flex items-center gap-2 text-[10px] uppercase tracking-widest text-muted">
      <div className="h-px flex-1 bg-border" />
      <span>{children}</span>
      <div className="h-px flex-1 bg-border" />
    </div>
  );
}

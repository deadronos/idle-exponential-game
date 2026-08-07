// Game loop: offline catch-up on boot + a 100ms simulation tick.

import { useCallback, useEffect, useState } from 'react';
import { applyOfflineProgress, type OfflineReport } from '../game/engine';
import { generateSystem } from '../game/generation';
import { useGame } from '../game/state';

export function useGameLoop() {
  const [bootReport, setBootReport] = useState<OfflineReport | null>(null);

  useEffect(() => {
    // Offline progress on boot (before the first tick).
    const state = useGame.getState();
    const now = Date.now();
    const elapsed = now - state.lastTick;
    if (elapsed > 1000) {
      const clone = JSON.parse(JSON.stringify(state)) as ReturnType<typeof useGame.getState>;
      const system = generateSystem(clone.seed, clone.run);
      const report = applyOfflineProgress(clone, system, now);
      useGame.setState(clone);
      setBootReport(report);
    }

    const interval = window.setInterval(() => {
      useGame.getState().tick(100);
    }, 100);
    return () => window.clearInterval(interval);
  }, []);

  const clearBootReport = useCallback(() => setBootReport(null), []);

  return { bootReport, clearBootReport };
}

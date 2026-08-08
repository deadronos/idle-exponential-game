// Game loop: offline catch-up on boot, then a single rAF loop that drives
// both the 100 ms simulation tick and the per-frame animation heartbeat.

import { useCallback, useEffect, useState } from 'react';
import { applyOfflineProgress, type OfflineReport } from '../game/engine';
import { generateSystem } from '../game/generation';
import { useGame } from '../game/state';
import { tickFrame } from './useFrame';

const TICK_MS = 100;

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

    // One rAF loop owns the cadence: simulation tick at 100 ms, frame bump
    // every animation frame. rAF throttles in hidden tabs, so the catch-up
    // when the tab returns home is handled by the same loop's accumulator.
    let raf = 0;
    let acc = 0;
    let last = performance.now();
    const loop = (t: number) => {
      acc += t - last;
      last = t;
      // Cap catch-up to a sane number of steps so a 10-minute background pause
      // doesn't lock the tab with hundreds of in-line ticks. The remaining
      // gap is reported as offline progress on the next boot if the tab is
      // reloaded; otherwise the simulation continues from here.
      let steps = 0;
      while (acc >= TICK_MS && steps < 50) {
        useGame.getState().tick(TICK_MS);
        acc -= TICK_MS;
        steps += 1;
      }
      if (acc >= TICK_MS) acc = 0;
      tickFrame();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const clearBootReport = useCallback(() => setBootReport(null), []);

  return { bootReport, clearBootReport };
}

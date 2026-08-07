// Quantum Foundry — main game loop hook.
//
// Wires the rAF + 100ms tick, drives offline progress, and exposes a
// "smooth numbers" ref so the UI can lerp displayed values for the
// floating-point effect requested by the spec.

import { useEffect, useRef, useState } from 'react';
import { TICK_MS, applyOfflineProgress, OFFLINE_CAP_MS } from '../game/engine';
import { useGame } from '../game/state';

interface LoopOptions {
  /** How fast displayed values lerp toward target (0..1). 0.18 ≈ "smooth". */
  smoothing?: number;
}

/**
 * useGameLoop — run once at the App root.
 *   1. Applies offline progress on mount.
 *   2. Schedules rAF which accumulates fractional time and fires the
 *      100ms tick when enough has passed.
 *   3. Auto-saves every 10s.
 */
export function useGameLoop(opts: LoopOptions = {}) {
  const smoothing = opts.smoothing ?? 0.18;
  const tick = useGame((s) => s.tick);
  const flush = useGame((s) => s.flush);
  const [bootReport, setBootReport] = useState<{ cappedMs: number; gains: { quanta: number } } | null>(null);

  // Smoothed numbers for visual floating-text interpolation.
  const smoothedRef = useRef({ quanta: 0, energy: 0, matter: 0 });
  const targetRef = useRef({ quanta: 0, energy: 0, matter: 0 });

  useEffect(() => {
    // Offline catch-up.
    const state = useGame.getState();
    const report = applyOfflineProgress(state);
    if (report.cappedMs > 0) {
      // Mutate via setState by re-importing — applyOfflineProgress already
      // mutated the live store object since zustand stores are mutable.
      useGame.setState({ resources: { ...state.resources }, lastTick: state.lastTick });
      setBootReport({ cappedMs: report.cappedMs, gains: { quanta: report.gains.quanta } });
    }

    let raf = 0;
    let lastFrame = performance.now();
    let lastTick = lastFrame;
    let lastSave = lastFrame;

    const frame = (now: number) => {
      lastFrame = now;

      // Production tick — fires every TICK_MS.
      if (now - lastTick >= TICK_MS) {
        tick(now - lastTick);
        lastTick = now;
      }

      // Auto-save every 10s. Zustand persist writes to storage on every set()
      // so this is mostly a safety net for storage-quota edge cases.
      if (now - lastSave >= 10_000) {
        useGame.setState({ lastSave: Date.now() });
        flush();
        lastSave = now;
      }

      // Smooth display values toward target.
      const r = useGame.getState().resources;
      const s = smoothedRef.current;
      s.quanta += (r.quanta - s.quanta) * smoothing;
      s.energy += (r.energy - s.energy) * smoothing;
      s.matter += (r.matter - s.matter) * smoothing;
      targetRef.current = r;

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    // Document-visibility resume: catch up large gaps.
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        const s = useGame.getState();
        const since = Date.now() - s.lastTick;
        if (since > OFFLINE_CAP_MS) {
          // Force a single big tick to keep numbers sane.
          tick(OFFLINE_CAP_MS);
        } else if (since > TICK_MS) {
          tick(since);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { smoothedRef, bootReport, clearBootReport: () => setBootReport(null) };
}

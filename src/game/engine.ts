// Quantum Foundry — game loop driver.
//
// The runtime split is intentional:
//   - rAF fires every frame (typically 60Hz); we use that for visual lerp
//     targets and a "smooth numbers" tween.
//   - A separate 100ms tick accumulates production. This keeps state updates
//     at 10Hz which is plenty for an idle game and avoids per-frame set().
//   - When the tab is restored, we apply offline progress (capped at 24h).
//
// We do NOT call requestAnimationFrame directly in the engine — the React
// layer (useGameLoop) owns the loop. The engine only exposes the math.

import { computeMultipliers, totalProduction } from './formulas';
import { PLANETS } from './planets';
import type { SaveShape } from './types';

export const TICK_MS = 100;
export const OFFLINE_CAP_MS = 24 * 60 * 60 * 1000;

export interface OfflineReport {
  durationMs: number;
  cappedMs: number;
  gains: { quanta: number; energy: number; matter: number };
}

/**
 * Apply offline progress to a save. Returns the report so the UI can show
 * "Welcome back — your factory earned X Quanta while you were gone".
 *
 * We cap the offline window at 24h per spec; longer absences get 24h worth
 * of production and the rest is silently discarded.
 */
export function applyOfflineProgress(
  save: SaveShape,
  now: number = Date.now(),
): OfflineReport {
  const elapsed = Math.max(0, now - save.lastTick);
  const capped = Math.min(elapsed, OFFLINE_CAP_MS);
  if (capped <= 0) {
    return { durationMs: elapsed, cappedMs: 0, gains: { quanta: 0, energy: 0, matter: 0 } };
  }
  const mult = computeMultipliers(save);
  const prod = totalProduction(save.buildings, mult);
  const planet = PLANETS[save.planets.active];
  const sec = capped / 1000;
  const gains = {
    quanta: (prod.quanta ?? 0) * sec,
    energy: (prod.energy ?? 0) * sec,
    matter: (prod.matter ?? 0) * sec,
  };
  // Mutate the save in-place — this function is called once at boot before
  // the first tick, so there's no race.
  save.resources.quanta += gains.quanta;
  save.resources.energy += gains.energy;
  save.resources.matter += gains.matter;
  save.lifetime.quanta += gains.quanta;
  save.lifetime.energy += gains.energy;
  save.lifetime.matter += gains.matter;
  save.lastTick = now;
  // Touched planet cost multiplier — we keep the active planet unchanged.
  void planet;
  return { durationMs: elapsed, cappedMs: capped, gains };
}

/**
 * Compute the player's effective production right now.
 * This is a thin wrapper kept here so the React layer doesn't need to
 * import formulas directly when it just wants a snapshot.
 */
export function snapshotProduction(save: SaveShape) {
  const mult = computeMultipliers(save);
  return totalProduction(save.buildings, mult);
}

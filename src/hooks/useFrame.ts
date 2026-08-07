// Lightweight external store for the rAF heartbeat.
//
// A single rAF loop in `useGameLoop` ticks this counter once per frame. UI
// components that need smooth animation (e.g. transit dots on the SystemMap)
// subscribe to it instead of running their own rAF.

import { create } from 'zustand';

export const useFrame = create<{ n: number }>(() => ({ n: 0 }));

/** Bump the frame counter. Called from the game loop, not by components. */
export function tickFrame(): void {
  useFrame.setState((s) => ({ n: s.n + 1 }));
}

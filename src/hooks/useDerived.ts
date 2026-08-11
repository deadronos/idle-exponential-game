// Derived state: everything the UI needs that is computed, not stored.

import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { MUTATIONS } from '../game/content';
import { currentRates } from '../game/engine';
import {
  buildTimeMs,
  computeMultipliers,
  DEFAULT_VOLATILE_CAP,
  diasporaPreview,
  extractionRate,
  hazardFactor,
  probeLossPerMinute,
  remainingReserves,
} from '../game/formulas';
import { generateSystem } from '../game/generation';
import { useGame } from '../game/state';
import type {
  BodyDef,
  Multipliers,
  ResourceKey,
  SaveShape,
  SystemDef,
  TaskKey,
} from '../game/types';

const RESOURCES: ResourceKey[] = ['minerals', 'volatiles', 'data'];

export interface BodyDerived {
  body: BodyDef;
  working: Record<TaskKey, number>;
  transitCount: number;
  remaining: Record<ResourceKey, number>;
  rates: Record<ResourceKey, number>;
  exhausted: boolean;
  /** Expected probe loss per minute on this body, given current working
   *  count, hazard, and research. 0 below the survival threshold. */
  expectedLossPerMinute: number;
}

export interface DerivedState {
  system: SystemDef;
  mult: Multipliers;
  rates: Record<ResourceKey, number>;
  deployed: number;
  idle: number;
  prestige: ReturnType<typeof diasporaPreview>;
  bodies: BodyDerived[];
  buildQueue: { count: number; etaMs: number; perUnitMs: number };
  mutationNames: string[];
  /** Effective volatile depot cap, with the v1 default applied for
   *  legacy saves. */
  volatileCap: number;
  /** Refinery queue snapshot. Undefined for saves predating the rework. */
  refineQueue: { pending: number; etaMs: number };
}

export function useDerived(): DerivedState {
  // Single shallow subscription grabs everything the math layer needs
  // (the 10 GameSnapshot fields) plus the four display-only fields
  // (seed/run for system gen, refineQueue + volatileCap for the depot UI).
  // The math layer accepts the wider object via structural typing — the
  // snapshot already has every GameSnapshot field, so no cast is needed.
  const snapshot = useGame(
    useShallow((s: SaveShape) => ({
      resources: s.resources,
      lifetime: s.lifetime,
      probes: s.probes,
      buildQueue: s.buildQueue,
      bodies: s.bodies,
      upgrades: s.upgrades,
      research: s.research,
      mutations: s.mutations,
      shards: s.shards,
      activeModifiers: s.activeModifiers,
      seed: s.seed,
      run: s.run,
      refineQueue: s.refineQueue,
      volatileCap: s.volatileCap,
    })),
  );

  const system = useMemo(
    () => generateSystem(snapshot.seed, snapshot.run),
    [snapshot.seed, snapshot.run],
  );

  const mult = useMemo(() => computeMultipliers(snapshot), [snapshot]);
  const rates = useMemo(() => currentRates(snapshot, system), [snapshot, system]);
  const prestige = useMemo(() => diasporaPreview(snapshot), [snapshot.lifetime, snapshot.shards]);

  const bodies: BodyDerived[] = useMemo(
    () =>
      system.bodies.map((body) => {
        const bs = snapshot.bodies[body.id];
        const working = bs?.working ?? { minerals: 0, volatiles: 0, data: 0 };
        const transitCount =
          bs?.transits.reduce((acc, t) => acc + t.count, 0) ?? 0;
        const consumed = bs?.consumed ?? { minerals: 0, volatiles: 0, data: 0 };
        const remaining = remainingReserves(body, consumed);
        const hf = hazardFactor(body.hazard, mult.hazardResist);
        const bodyRates = {} as Record<ResourceKey, number>;
        for (const res of RESOURCES) {
          bodyRates[res] = extractionRate(
            working[res],
            res,
            body.factors[res],
            mult,
            hf,
          );
        }
        return {
          body,
          working,
          transitCount,
          remaining,
          rates: bodyRates,
          exhausted: RESOURCES.every((res) => remaining[res] <= 0),
          expectedLossPerMinute: probeLossPerMinute(
            working.minerals + working.volatiles + working.data,
            body.hazard,
            mult.hazardResist,
          ),
        };
      }),
    [system, snapshot.bodies, mult],
  );

  const deployed = useMemo(
    () =>
      bodies.reduce(
        (acc, b) =>
          acc +
          b.working.minerals +
          b.working.volatiles +
          b.working.data +
          b.transitCount,
        0,
      ),
    [bodies],
  );

  const mutationNames = snapshot.mutations.map((id) => MUTATIONS[id]?.name ?? id);

  return {
    system,
    mult,
    rates,
    deployed,
    idle: snapshot.probes - deployed,
    prestige,
    bodies,
    buildQueue: {
      count: snapshot.buildQueue.count,
      etaMs: snapshot.buildQueue.etaMs,
      perUnitMs: buildTimeMs(mult.buildSpeed),
    },
    mutationNames,
    volatileCap: snapshot.volatileCap ?? DEFAULT_VOLATILE_CAP,
    refineQueue: snapshot.refineQueue ?? { pending: 0, etaMs: 0 },
  };
}

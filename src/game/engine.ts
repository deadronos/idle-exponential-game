// Progenitor — simulation engine. Pure functions over SaveShape + SystemDef,
// so the React layer only owns the loop timing.

import { EVENTS } from './content';
import {
  addVolatilesCapped,
  buildTimeMs,
  computeMultipliers,
  extractionRate,
  hazardFactor,
  applyProbeSurvival,
  REFINE_BATCH_MS,
  remainingReserves,
} from './formulas';
import type {
  ActiveModifier,
  EventLogEntry,
  GameSnapshot,
  ResourceKey,
  SaveShape,
  SystemDef,
  TransitBatch,
} from './types';

export const TICK_MS = 100;
export const OFFLINE_CAP_MS = 24 * 60 * 60 * 1000;
export const EVENT_MIN_MS = 120_000;
export const EVENT_MAX_MS = 300_000;

const RESOURCES: ResourceKey[] = ['minerals', 'volatiles', 'data'];

let eventIdCounter = 1;

/** Total per-second extraction across all bodies. */
export function currentRates(
  save: GameSnapshot,
  system: SystemDef,
): Record<ResourceKey, number> {
  const mult = computeMultipliers(save);
  const rates: Record<ResourceKey, number> = { minerals: 0, volatiles: 0, data: 0 };
  for (const body of system.bodies) {
    const bs = save.bodies[body.id];
    if (!bs) continue;
    const hf = hazardFactor(body.hazard, mult.hazardResist);
    for (const res of RESOURCES) {
      rates[res] += extractionRate(bs.working[res], res, body.factors[res], mult, hf);
    }
  }
  return rates;
}

/** One simulation step. Mutates the save in place. */
export function tick(
  save: SaveShape,
  system: SystemDef,
  dtMs: number,
  now: number,
  rng: () => number = Math.random,
): void {
  if (dtMs <= 0) return;
  advanceTransits(save, dtMs);
  advanceBuildQueue(save, dtMs);
  advanceRefineQueue(save, dtMs);
  applyExtraction(save, system, dtMs, rng);
  expireModifiers(save, now);
  if (save.nextEventAt <= now) {
    handleEvent(save, system, now);
  }
  save.lastTick = now;
}

/** Arrive transit batches whose eta has elapsed. */
export function advanceTransits(save: SaveShape, dtMs: number): void {
  for (const key of Object.keys(save.bodies)) {
    const bs = save.bodies[key];
    const arrived: TransitBatch[] = [];
    const rest: TransitBatch[] = [];
    for (const t of bs.transits) {
      const remaining = t.etaMs - dtMs;
      if (remaining <= 0) {
        arrived.push(t);
      } else {
        rest.push({ ...t, etaMs: remaining });
      }
    }
    for (const t of arrived) {
      if (t.scout) {
        // Scout: reveal the body and consume the probes (no return, no
        // working pool). The fog of war lifts on first contact.
        bs.discovered = true;
        save.probes = Math.max(0, save.probes - t.count);
      } else {
        bs.working[t.task] += t.count;
        // Any probe arrival also reveals the body — discovery is automatic.
        bs.discovered = true;
      }
    }
    bs.transits = rest;
  }
}

/** Fabricate queued probes sequentially. */
export function advanceBuildQueue(save: SaveShape, dtMs: number): void {
  const q = save.buildQueue;
  if (q.count <= 0) return;
  q.etaMs -= dtMs;
  const mult = computeMultipliers(save);
  while (q.count > 0 && q.etaMs <= 0) {
    q.count -= 1;
    save.probes += 1;
    q.etaMs += buildTimeMs(mult.buildSpeed);
  }
}

/**
 * Deliver queued refinery volatiles one unit at a time, every REFINE_BATCH_MS.
 * Hops when the depot cap is full — paused until the player spends or
 * upgrades the cap. Lifetime tracking is handled by addVolatilesCapped.
 */
export function advanceRefineQueue(save: SaveShape, dtMs: number): void {
  const q = save.refineQueue;
  if (!q || q.pending <= 0) return;
  q.etaMs -= dtMs;
  while (q.pending > 0 && q.etaMs <= 0) {
    const delivered = addVolatilesCapped(save, 1);
    if (delivered <= 0) {
      // Depot full — pause delivery but keep the queue intact. The player
      // has to spend or upgrade the cap to resume.
      q.etaMs = 0;
      return;
    }
    q.pending -= 1;
    if (q.pending > 0) q.etaMs += REFINE_BATCH_MS;
  }
}

/** Extract resources, capped by each body's remaining reserves. Also rolls
 *  per-tick probe survival on hazardous bodies. */
export function applyExtraction(
  save: SaveShape,
  system: SystemDef,
  dtMs: number,
  rng: () => number = Math.random,
): void {
  const mult = computeMultipliers(save);
  const dt = dtMs / 1000;
  for (const body of system.bodies) {
    const bs = save.bodies[body.id];
    if (!bs) continue;
    const workingTotal =
      bs.working.minerals + bs.working.volatiles + bs.working.data;
    if (workingTotal > 0) {
      const { lost } = applyProbeSurvival(
        workingTotal,
        body.hazard,
        mult.hazardResist,
        dt,
        rng,
      );
      if (lost > 0) {
        // Drain from the largest working task first; deterministic and
        // predictable for the player (specialisation is risky).
        let remaining = lost;
        const tasks = RESOURCES
          .map((res) => ({ res, n: bs.working[res] }))
          .sort((a, b) => b.n - a.n);
        for (const { res } of tasks) {
          if (remaining <= 0) break;
          const take = Math.min(bs.working[res], remaining);
          bs.working[res] -= take;
          remaining -= take;
        }
        save.stats.probesLost = (save.stats.probesLost ?? 0) + lost;
      }
    }
    const hf = hazardFactor(body.hazard, mult.hazardResist);
    for (const res of RESOURCES) {
      const n = bs.working[res];
      if (n <= 0) continue;
      const rate = extractionRate(n, res, body.factors[res], mult, hf);
      const remaining = remainingReserves(body, bs.consumed)[res];
      const produced = Math.min(rate * dt, Math.max(0, remaining));
      if (produced <= 0) continue;
      bs.consumed[res] += produced;
      save.resources[res] += produced;
      save.lifetime[res] += produced;
    }
  }
}

/** Drop timed modifiers that have expired. */
export function expireModifiers(save: SaveShape, now: number): void {
  save.activeModifiers = save.activeModifiers.filter((m) => m.expiresAt > now);
}

/**
 * Fire one random event: grant a resource burst or apply a timed modifier,
 * then schedule the next event. `rng` is injectable for tests.
 */
export function handleEvent(
  save: SaveShape,
  system: SystemDef,
  now: number,
  rng: () => number = Math.random,
): void {
  const ev = EVENTS[Math.floor(rng() * EVENTS.length)];
  let tone: EventLogEntry['tone'] = 'info';

  if (ev.grant) {
    const rates = currentRates(save, system);
    const amount = rates[ev.grant.target] * ev.grant.secondsOfRate;
    if (ev.grant.target === 'volatiles') {
      // Volatile grants respect the depot cap; overflow is wasted.
      const delivered = addVolatilesCapped(save, amount);
      if (delivered < amount) tone = 'info';
    } else {
      save.resources[ev.grant.target] += amount;
      save.lifetime[ev.grant.target] += amount;
      tone = 'good';
    }
  }
  if (ev.modifier) {
    const mod: ActiveModifier = {
      id: ev.id,
      kind: ev.modifier.kind,
      target: ev.modifier.target,
      value: ev.modifier.value,
      expiresAt: now + ev.modifier.durationMs,
    };
    save.activeModifiers.push(mod);
    tone = mod.value < 1 ? 'bad' : 'good';
  }

  save.eventLog = [
    ...save.eventLog.slice(-20),
    {
      id: eventIdCounter++,
      at: now,
      text: `${ev.name} — ${ev.description}`,
      tone,
    },
  ];
  save.nextEventAt = now + Math.floor(EVENT_MIN_MS + rng() * (EVENT_MAX_MS - EVENT_MIN_MS));
}

export interface OfflineReport {
  durationMs: number;
  cappedMs: number;
  gains: Record<ResourceKey, number>;
}

/**
 * Apply offline progress (capped at 24h). Extraction is exact per-body
 * (respecting reserves); transits and the build queue advance; modifiers
 * expire by wall clock. New events are not generated while away. Probe
 * survival is applied with `Math.random` (no offline RNG) since the result
 * is only a rough estimate of what would have happened.
 */
export function applyOfflineProgress(
  save: SaveShape,
  system: SystemDef,
  now: number = Date.now(),
): OfflineReport {
  const elapsed = Math.max(0, now - save.lastTick);
  const capped = Math.min(elapsed, OFFLINE_CAP_MS);
  if (capped <= 0) {
    save.lastTick = now;
    return { durationMs: elapsed, cappedMs: 0, gains: { minerals: 0, volatiles: 0, data: 0 } };
  }

  const before = { ...save.resources };
  advanceTransits(save, capped);

  const q = save.buildQueue;
  const mult = computeMultipliers(save);
  let t = capped;
  while (q.count > 0 && t > 0) {
    if (q.etaMs > t) {
      q.etaMs -= t;
      t = 0;
      break;
    }
    t -= q.etaMs;
    q.count -= 1;
    save.probes += 1;
    q.etaMs = buildTimeMs(mult.buildSpeed);
  }

  // Drain the refinery queue over the offline window.
  let refineT = capped;
  const rq = save.refineQueue;
  while (rq && rq.pending > 0 && refineT > 0) {
    if (rq.etaMs > refineT) {
      rq.etaMs -= refineT;
      refineT = 0;
      break;
    }
    refineT -= rq.etaMs;
    const delivered = addVolatilesCapped(save, 1);
    if (delivered <= 0) {
      rq.etaMs = 0;
      break;
    }
    rq.pending -= 1;
    rq.etaMs = rq.pending > 0 ? REFINE_BATCH_MS : 0;
  }

  applyExtraction(save, system, capped);
  expireModifiers(save, now);
  save.lastTick = now;

  const gains: Record<ResourceKey, number> = {
    minerals: save.resources.minerals - before.minerals,
    volatiles: save.resources.volatiles - before.volatiles,
    data: save.resources.data - before.data,
  };
  return { durationMs: elapsed, cappedMs: capped, gains };
}

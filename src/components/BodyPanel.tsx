import { useState } from 'react';
import { BODY_MODIFIERS, BODY_TYPE_META } from '../game/generation';
import { distance, fuelCost, SCOUT_FUEL_MULT, travelMs } from '../game/formulas';
import { useGame } from '../game/state';
import { useDerived } from '../hooks/useDerived';
import type { TaskKey } from '../game/types';
import { formatDuration, formatNumber, formatPercent, formatRate } from '../utils/number';

interface Props {
  bodyId: string | null;
  onClose: () => void;
}

const TASKS: TaskKey[] = ['minerals', 'volatiles', 'data'];

export default function BodyPanel({ bodyId, onClose }: Props) {
  const { bodies, system, mult, idle } = useDerived();
  const resources = useGame((s) => s.resources);
  const send = useGame((s) => s.send);
  const sendScout = useGame((s) => s.sendScout);
  const recall = useGame((s) => s.recall);
  const reassign = useGame((s) => s.reassign);
  const discovered = useGame((s) => s.bodies[bodyId ?? '']?.discovered ?? false);
  const [reassignTarget, setReassignTarget] = useState<string>('');
  const [reassignTask, setReassignTask] = useState<TaskKey>('minerals');

  const derived = bodies.find((b) => b.body.id === bodyId);
  if (!derived) return null;

  const { body, working, transitCount, remaining, rates, exhausted } = derived;
  const homeToBody = distance(system.home, body);
  const fuelPerProbe = fuelCost(homeToBody, 1, mult.fuelEfficiency);
  const launchable = Math.min(idle, Math.floor(resources.volatiles / Math.max(0.0001, fuelPerProbe)));

  const smallBtn =
    'btn px-1.5 py-0.5 text-[10px]';

  if (!discovered) {
    const scoutFuel = fuelPerProbe * SCOUT_FUEL_MULT;
    const scoutEta = travelMs(homeToBody, mult.travelSpeed);
    const canScout = idle >= 1 && resources.volatiles >= scoutFuel;
    const noProbe = idle < 1;
    const noFuel = !noProbe && resources.volatiles < scoutFuel;
    return (
      <div className="absolute right-3 top-3 z-20 w-96 rounded-lg border border-border bg-panel/95 p-4 shadow-xl backdrop-blur">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-white">Undiscovered body</div>
            <div className="text-[11px] text-muted">
              Orbit {Math.round(body.orbitRadius)}px · signature unknown
            </div>
          </div>
          <button className="btn px-2" onClick={onClose}>
            Esc
          </button>
        </div>

        <div className="mb-3 rounded border border-border bg-bg/40 p-3 text-[11px] leading-relaxed text-muted">
          No sensor data on this body. Send a scout probe to reveal its
          resources, type, and anomalies. The scout is consumed by the scan and
          does not return. <span className="text-white">Tip:</span> any mining
          probe sent here will also discover it on arrival, but you'll commit
          before you know what's there.
        </div>

        <div className="mb-2 text-[11px] text-muted">
          Cost: 1 probe · {formatNumber(scoutFuel)}V fuel · travel {formatDuration(scoutEta)}
        </div>

        <button
          className="btn btn-primary w-full py-2"
          disabled={!canScout}
          onClick={() => sendScout(body.id)}
        >
          {noProbe ? 'No idle probe to send' : noFuel ? `Need ${formatNumber(scoutFuel)}V fuel` : 'Send scout'}
        </button>
      </div>
    );
  }

  return (
    <div className="absolute right-3 top-3 z-20 w-96 rounded-lg border border-border bg-panel/95 p-4 shadow-xl backdrop-blur">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-white">{body.name}</div>
          <div className="text-[11px] text-muted">
            {BODY_TYPE_META[body.type] ? body.type.toUpperCase() : 'FOUNDRY'} · hazard{' '}
            {formatPercent(body.hazard)} · {body.modifier ? BODY_MODIFIERS[body.modifier].name : 'no anomaly'}
          </div>
        </div>
        <button className="btn px-2" onClick={onClose}>
          Esc
        </button>
      </div>

      {exhausted && (
        <div className="mb-2 rounded border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-200">
          Body depleted — the swarm has consumed everything here.
        </div>
      )}

      {derived.expectedLossPerMinute >= 1 && (
        <div className="mb-2 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-200">
          Recall before disaster — losing{' '}
          <span className="font-semibold text-white">
            {formatNumber(derived.expectedLossPerMinute)} probes/min
          </span>{' '}
          to hazard {formatPercent(body.hazard)}
          {mult.hazardResist > 0
            ? ` (resistance ${formatPercent(mult.hazardResist)})`
            : ''}
          . Research more hazard resistance to slow the bleed.
        </div>
      )}

      <div className="mb-3 text-[11px] text-muted">
        {transitCount > 0 ? `${transitCount} probes in transit here` : 'No probes in transit'} · fuel per
        probe: {formatNumber(fuelPerProbe)}V
      </div>

      <div className="flex flex-col gap-2">
        {TASKS.map((task) => {
          const n = working[task];
          const canRecall = n > 0;
          const canSend = idle > 0 && resources.volatiles > 0;
          return (
            <div key={task} className="rounded border border-border bg-bg/40 p-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs capitalize text-white">{task}</span>
                  <span className="ml-2 text-[10px] text-muted">
                    {n} working
                    {transitCount > 0 ? ` · ${transitCount} incoming` : ''}
                  </span>
                </div>
                <span className="text-[10px] text-muted">
                  {formatRate(rates[task])} · {formatNumber(remaining[task])} left
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-1">
                <button
                  className={`${smallBtn} flex-1`}
                  disabled={!canSend || launchable < 1}
                  onClick={() => send(body.id, task, 1)}
                >
                  Send 1
                </button>
                <button
                  className={`${smallBtn} flex-1`}
                  disabled={!canSend || launchable < 5}
                  onClick={() => send(body.id, task, 5)}
                >
                  Send 5
                </button>
                <button
                  className={`${smallBtn} flex-1`}
                  disabled={!canSend}
                  onClick={() => send(body.id, task, launchable)}
                >
                  Send {Math.max(0, launchable)}
                </button>
                <button
                  className={`${smallBtn} flex-1`}
                  disabled={!canRecall}
                  onClick={() => recall(body.id, task, 1)}
                >
                  Recall 1
                </button>
                <button
                  className={`${smallBtn} flex-1`}
                  disabled={!canRecall}
                  onClick={() => recall(body.id, task, n)}
                >
                  Recall {n}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 border-t border-border pt-2">
        <div className="mb-1 text-[10px] uppercase tracking-wider text-muted">Reassign to another body</div>
        <div className="flex items-center gap-1">
          <select
            className="flex-1 rounded border border-border bg-panel px-1 py-1 text-xs"
            value={reassignTarget}
            onChange={(e) => setReassignTarget(e.target.value)}
          >
            <option value="">target…</option>
            {bodies
              .filter((b) => b.body.id !== body.id)
              .map((b) => (
                <option key={b.body.id} value={b.body.id}>
                  {b.body.name}
                </option>
              ))}
          </select>
          <select
            className="rounded border border-border bg-panel px-1 py-1 text-xs"
            value={reassignTask}
            onChange={(e) => setReassignTask(e.target.value as TaskKey)}
          >
            {TASKS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <button
            className={smallBtn}
            disabled={!reassignTarget || working.minerals + working.volatiles + working.data < 1}
            onClick={() => {
              if (!reassignTarget) return;
              // Pick whichever task actually has probes here, so the move
              // doesn't silently fail when only volatiles/data are working.
              const sourceTask = (TASKS.find((t) => working[t] > 0) ?? 'minerals') as TaskKey;
              reassign(body.id, sourceTask, reassignTarget, reassignTask, 1);
            }}
          >
            Move 1
          </button>
        </div>
      </div>
    </div>
  );
}

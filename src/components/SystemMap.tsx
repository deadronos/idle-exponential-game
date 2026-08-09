import { useGame } from '../game/state';
import { useDerived } from '../hooks/useDerived';
import { useFrame } from '../hooks/useFrame';
import type { BodyDef, TaskKey, SystemDef } from '../game/types';
import { formatNumber } from '../utils/number';

interface Props {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onSalvage: () => void;
}

const VIEW = 1000;
const CENTER = 500;

const TASK_COLOR: Record<TaskKey, string> = {
  minerals: '#c08457',
  volatiles: '#7dd3fc',
  data: '#fbbf24',
};

function posFor(system: SystemDef, id: string) {
  if (id === 'home') return { x: CENTER + 140, y: CENTER };
  const b = system.bodies.find((x) => x.id === id);
  if (!b) return { x: CENTER, y: CENTER };
  return {
    x: CENTER + Math.cos(b.orbitAngle) * b.orbitRadius,
    y: CENTER + Math.sin(b.orbitAngle) * b.orbitRadius,
  };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export default function SystemMap({ selectedId, onSelect, onSalvage }: Props) {
  const { system, bodies, idle } = useDerived();
  const bodyStates = useGame((s) => s.bodies);
  // Subscribe to the shared rAF heartbeat so transit dots animate smoothly
  // without each component running its own animation frame.
  useFrame((s) => s.n);

  return (
    <svg
      viewBox={`0 0 ${VIEW} ${VIEW}`}
      className="h-full w-full cursor-crosshair select-none"
      onClick={onSalvage}
    >
      <defs>
        <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={system.star.color} stopOpacity="0.9" />
          <stop offset="35%" stopColor={system.star.color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={system.star.color} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Orbit rings */}
      {system.bodies.map((b) => (
        <circle
          key={`orbit-${b.id}`}
          cx={CENTER}
          cy={CENTER}
          r={b.orbitRadius}
          fill="none"
          stroke="rgba(138,147,184,0.12)"
          strokeDasharray="2 6"
        />
      ))}

      {/* Star */}
      <circle cx={CENTER} cy={CENTER} r={70} fill="url(#starGlow)" />
      <circle cx={CENTER} cy={CENTER} r={12} fill={system.star.color} />
      <text x={CENTER} y={CENTER - 40} textAnchor="middle" fill="#8a93b8" fontSize="13">
        {system.star.name}
      </text>

      {/* Foundry */}
      <HomeMarker pos={posFor(system, 'home')} idle={idle} selected={selectedId === 'home'} onSelect={onSelect} />

      {/* Bodies */}
      {bodies.map(({ body, working, transitCount, remaining, exhausted }) => {
        const pos = posFor(system, body.id);
        const totalWorking =
          working.minerals + working.volatiles + working.data;
        const selected = selectedId === body.id;
        const discovered = bodyStates[body.id]?.discovered ?? false;
        if (!discovered) {
          // Fog marker: dashed outline + ?, no real data leaks. Still
          // clickable so the player can open the scan panel.
          return (
            <g
              key={body.id}
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(body.id);
              }}
            >
              <title>Undiscovered — send a scout or mining probe to reveal</title>
              {selected && (
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={body.size + 8}
                  fill="none"
                  stroke="#7df9ff"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
              )}
              <circle
                cx={pos.x}
                cy={pos.y}
                r={body.size}
                fill="none"
                stroke="#3a4a6a"
                strokeWidth={1.5}
                strokeDasharray="3 3"
              />
              <text
                x={pos.x}
                y={pos.y + 5}
                textAnchor="middle"
                fontSize="16"
                fill="#8a93b8"
                style={{ pointerEvents: 'none' }}
              >
                ?
              </text>
              <text
                x={pos.x}
                y={pos.y + body.size + 16}
                textAnchor="middle"
                fontSize="11"
                fill="#8a93b8"
              >
                Undiscovered
              </text>
              <TransitDots system={system} bodyStates={bodyStates} bodyId={body.id} />
            </g>
          );
        }
        return (
          <g
            key={body.id}
            className="cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(body.id);
            }}
          >
            <title>
              {body.name} — {totalWorking} working, {transitCount} in transit
            </title>
            {selected && (
              <circle cx={pos.x} cy={pos.y} r={body.size + 10} fill="none" stroke="#7df9ff" strokeWidth="2" />
            )}
            <circle
              cx={pos.x}
              cy={pos.y}
              r={body.size}
              fill={body.color}
              fillOpacity={exhausted ? 0.2 : 0.85}
              stroke={body.color}
              strokeWidth={1.5}
            />
            <text
              x={pos.x}
              y={pos.y + body.size + 16}
              textAnchor="middle"
              fontSize="11"
              fill={exhausted ? '#f87171' : '#c9d2ef'}
            >
              {exhausted ? `${body.name} · DEPLETED` : body.name}
            </text>
            <text x={pos.x} y={pos.y + body.size + 29} textAnchor="middle" fontSize="9" fill="#8a93b8">
              {formatNumber(remaining.minerals)}M · {formatNumber(remaining.volatiles)}V ·{' '}
              {formatNumber(remaining.data)}D
            </text>
            <WorkingDots pos={pos} body={body} working={working} />
            <TransitDots system={system} bodyStates={bodyStates} bodyId={body.id} />
          </g>
        );
      })}

      <text x={16} y={24} fill="#8a93b8" fontSize="11" className="pointer-events-none">
        Click a body to inspect · click space to salvage · ? bodies are undiscovered
      </text>
    </svg>
  );
}

function HomeMarker({
  pos,
  idle,
  selected,
  onSelect,
}: {
  pos: { x: number; y: number };
  idle: number;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <g
      className="cursor-pointer"
      onClick={(e) => {
        e.stopPropagation();
        onSelect('home');
      }}
    >
      <title>Foundry-01 — {idle} idle probes</title>
      {selected && <circle cx={pos.x} cy={pos.y} r={22} fill="none" stroke="#7df9ff" strokeWidth="2" />}
      <rect x={pos.x - 10} y={pos.y - 10} width={20} height={20} rx={4} fill="#34d399" fillOpacity="0.9" />
      <text x={pos.x} y={pos.y + 26} textAnchor="middle" fontSize="11" fill="#8a93b8">
        Foundry · {idle} idle
      </text>
    </g>
  );
}

function WorkingDots({
  pos,
  body,
  working,
}: {
  pos: { x: number; y: number };
  body: BodyDef;
  working: Record<TaskKey, number>;
}) {
  const dots: Array<{ x: number; y: number; color: string }> = [];
  const tasks = (Object.keys(TASK_COLOR) as TaskKey[]).filter((t) => working[t] > 0);
  let k = 0;
  for (const task of tasks) {
    const count = Math.min(working[task], 6);
    for (let i = 0; i < count; i++) {
      const a = k * 2.399963;
      const r = body.size + 7 + (k % 3) * 5;
      dots.push({ x: pos.x + Math.cos(a) * r, y: pos.y + Math.sin(a) * r, color: TASK_COLOR[task] });
      k++;
    }
  }
  return (
    <>
      {dots.slice(0, 14).map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={2.2} fill={d.color} opacity="0.95" />
      ))}
    </>
  );
}

function TransitDots({
  system,
  bodyStates,
  bodyId,
}: {
  system: SystemDef;
  bodyStates: ReturnType<typeof useGame.getState>['bodies'];
  bodyId: string;
}) {
  const batches = bodyStates[bodyId]?.transits ?? [];
  const dots: Array<{ x: number; y: number; color: string }> = [];
  for (const t of batches) {
    const from = posFor(system, t.from);
    const to = posFor(system, t.to);
    const p = clamp01(1 - t.etaMs / Math.max(1, t.totalMs));
    const count = Math.min(t.count, 6);
    for (let i = 0; i < count; i++) {
      const off = (i - count / 2) * 3.5;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const len = Math.hypot(dx, dy) || 1;
      const px = -dy / len;
      const py = dx / len;
      dots.push({
        x: from.x + dx * p + px * off,
        y: from.y + dy * p + py * off,
        color: TASK_COLOR[t.task],
      });
    }
  }
  return (
    <>
      {dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={2.4} fill={d.color} stroke="#070b18" strokeWidth={0.6} />
      ))}
    </>
  );
}

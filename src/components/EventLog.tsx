import { EVENTS } from '../game/content';
import { useGame } from '../game/state';
import { formatDuration } from '../utils/number';

const TONE_COLOR = { info: 'text-muted', good: 'text-emerald-300', bad: 'text-rose-300' };

export default function EventLog() {
  const eventLog = useGame((s) => s.eventLog);
  const activeModifiers = useGame((s) => s.activeModifiers);

  return (
    <div className="flex items-center gap-3 overflow-hidden border-t border-border bg-bg/70 px-3 py-1.5 text-[11px]">
      {activeModifiers.map((m) => {
        const def = EVENTS.find((e) => e.id === m.id);
        const remaining = Math.max(0, m.expiresAt - Date.now());
        return (
          <span
            key={`${m.id}-${m.expiresAt}`}
            className={`rounded-full border px-2 py-0.5 ${
              m.value < 1
                ? 'border-rose-500/40 text-rose-200'
                : 'border-emerald-500/40 text-emerald-200'
            }`}
          >
            {def?.name} · {formatDuration(remaining)}
          </span>
        );
      })}
      <span className="ml-auto flex items-center gap-3">
        {eventLog.slice(-6).map((entry) => (
          <span key={entry.id} className={TONE_COLOR[entry.tone]}>
            {entry.text}
          </span>
        ))}
      </span>
    </div>
  );
}

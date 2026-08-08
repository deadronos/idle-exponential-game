import { useRef } from 'react';
import { SAVE_KEY } from '../game/state';
import { useGame } from '../game/state';
import type { SaveShape } from '../game/types';

export default function SaveLoad() {
  const fileRef = useRef<HTMLInputElement>(null);
  const reset = useGame((s) => s.reset);
  const importSave = useGame((s) => s.importSave);

  const onExport = () => {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const blob = new Blob([raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'progenitor-save.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const onImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as { state?: SaveShape } | SaveShape;
        const save = 'state' in parsed && parsed.state ? parsed.state : (parsed as SaveShape);
        importSave(save);
      } catch {
        // ignore malformed files
      }
    };
    reader.readAsText(file);
  };

  const btn =
    'rounded border border-border bg-bg/60 px-2 py-1 text-xs text-muted hover:border-accent hover:text-white transition-colors';

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="text-xs text-muted">
        The game auto-saves every 10 seconds to local storage under{' '}
        <code className="text-white">{SAVE_KEY}</code>.
      </div>
      <div className="flex gap-2">
        <button className={btn} onClick={onExport}>
          Export save
        </button>
        <button className={btn} onClick={() => fileRef.current?.click()}>
          Import save
        </button>
        <button
          className="rounded border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-xs text-rose-200 hover:bg-rose-500/20 transition-colors"
          onClick={() => {
            if (window.confirm('Hard reset the swarm? This cannot be undone.')) reset();
          }}
        >
          Hard reset
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onImport(file);
          e.target.value = '';
        }}
      />
    </div>
  );
}

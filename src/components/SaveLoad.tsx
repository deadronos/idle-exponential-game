// SaveLoad — JSON export / import and hard reset.

import { useRef, useState } from 'react';
import { useGame } from '../game/state';
import { SAVE_VERSION, type SaveShape } from '../game/types';
import { formatNumber } from '../utils/number';

interface Props {
  onClose: () => void;
}

export function SaveLoad({ onClose }: Props) {
  const state = useGame.getState();
  const importSave = useGame((s) => s.importSave);
  const reset = useGame((s) => s.reset);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onExport = () => {
    const data = JSON.stringify(
      {
        ...state,
        version: SAVE_VERSION,
        // Strip non-serializable actions by re-serializing from getState() minus actions.
      },
      null,
      2,
    );
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quantum-foundry-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const onImport = async (file: File) => {
    setError(null);
    try {
      const text = await file.text();
      const json = JSON.parse(text) as SaveShape;
      if (json.version !== SAVE_VERSION) {
        setError(`Incompatible save version (${json.version}). Expected ${SAVE_VERSION}.`);
        return;
      }
      importSave(json);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const onHardReset = () => {
    if (!confirm('This will erase your save. Continue?')) return;
    reset();
    onClose();
  };

  return (
    <div className="panel flex h-full flex-col p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-display text-lg tracking-widest text-accent">SAVE / LOAD</h2>
        <button className="btn" onClick={onClose}>Close (Esc)</button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-md border border-border bg-bg/40 p-3">
          <h3 className="text-sm font-semibold text-text">Export</h3>
          <p className="mt-1 text-[11px] text-muted">
            Download your save as JSON. Auto-saves to localStorage every 10s.
          </p>
          <button className="btn btn-primary mt-2 w-full" onClick={onExport}>
            Download .json
          </button>
        </div>

        <div className="rounded-md border border-border bg-bg/40 p-3">
          <h3 className="text-sm font-semibold text-text">Import</h3>
          <p className="mt-1 text-[11px] text-muted">
            Load a previously exported save file.
          </p>
          <input
            ref={fileInput}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImport(f);
            }}
          />
          <button className="btn btn-primary mt-2 w-full" onClick={() => fileInput.current?.click()}>
            Choose file…
          </button>
          {error && <div className="mt-2 text-[11px] text-bad">{error}</div>}
        </div>

        <div className="rounded-md border border-bad/40 bg-bad/5 p-3 md:col-span-2">
          <h3 className="text-sm font-semibold text-bad">Hard reset</h3>
          <p className="mt-1 text-[11px] text-muted">
            Wipes the entire save from localStorage. Cannot be undone.
          </p>
          <button className="btn mt-2 w-full border-bad/60 text-bad hover:bg-bad/10" onClick={onHardReset}>
            Erase everything
          </button>
        </div>
      </div>

      <div className="mt-4 rounded-md border border-border bg-bg/40 p-3 text-[11px] text-muted">
        <div className="font-semibold text-text">Current snapshot</div>
        <div className="mt-1 grid grid-cols-2 gap-1 md:grid-cols-4">
          <span>Quanta: <span className="numeric text-quanta">{formatNumber(state.resources.quanta)}</span></span>
          <span>Energy: <span className="numeric text-energy">{formatNumber(state.resources.energy)}</span></span>
          <span>Matter: <span className="numeric text-matter">{formatNumber(state.resources.matter)}</span></span>
          <span>Shards: <span className="numeric text-accent2">{formatNumber(state.shards)}</span></span>
        </div>
      </div>
    </div>
  );
}

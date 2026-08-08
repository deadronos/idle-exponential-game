// Global hotkeys for panels and quick actions.

import { useEffect } from 'react';

export type ShortcutAction =
  | 'open:research'
  | 'open:upgrades'
  | 'open:stats'
  | 'open:save'
  | 'open:prestige'
  | 'close'
  | 'buy:probe'
  | 'salvage';

export function useKeyboardShortcuts(onAction: (action: ShortcutAction) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      switch (key) {
        case 'r':
          onAction('open:research');
          break;
        case 'u':
          onAction('open:upgrades');
          break;
        case 'e':
          onAction('open:stats');
          break;
        case 's':
          onAction('open:save');
          break;
        case 'p':
          onAction('open:prestige');
          break;
        case 'escape':
          onAction('close');
          break;
        case '1':
          onAction('buy:probe');
          break;
        case ' ':
          e.preventDefault();
          onAction('salvage');
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onAction]);
}

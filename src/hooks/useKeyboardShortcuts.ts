// Quantum Foundry — keyboard shortcuts.
//
// 1..4 = buy 1 of each building (in BUILDING_ORDER)
// Space = manual click
// S = open Save / Load panel
// P = open Prestige modal
// R = open Research panel
// E = open Stats panel
//
// Inputs are ignored when focus is inside a text field.

import { useEffect } from 'react';
import { BUILDING_ORDER } from '../game/buildings';
import { useGame } from '../game/state';

export type ShortcutHandler = (action: string) => void;

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
}

export function useKeyboardShortcuts(onAction: ShortcutHandler) {
  const buyBuilding = useGame((s) => s.buyBuilding);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.repeat) return;
      switch (e.key) {
        case '1':
        case '2':
        case '3':
        case '4': {
          const idx = Number(e.key) - 1;
          const id = BUILDING_ORDER[idx];
          if (id) {
            e.preventDefault();
            buyBuilding(id, 1);
            onAction('buy:' + id);
          }
          break;
        }
        case ' ':
        case 'Spacebar': {
          e.preventDefault();
          onAction('click');
          break;
        }
        case 's':
        case 'S':
          onAction('open:save');
          break;
        case 'p':
        case 'P':
          onAction('open:prestige');
          break;
        case 'r':
        case 'R':
          onAction('open:research');
          break;
        case 'e':
        case 'E':
          onAction('open:stats');
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [buyBuilding, onAction]);
}

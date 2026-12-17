import { useEffect, useRef } from 'react';
import { resolvePosShortcut, type PosShortcutContext } from './pos-shortcuts';

export interface PosShortcutHandlers {
  getContext: () => PosShortcutContext;
  focusScan: () => void;
  checkout: () => void;
  escape: () => void;
  adjustLast: (delta: 1 | -1) => void;
  captureScan: (char: string) => void;
}

/**
 * Registers the POS keyboard flow on the window: F2 scan, F4 charge, Esc
 * cancel, +/- quantity, and capturing stray scanner keystrokes when focus is
 * lost. Handlers are read from a ref so the listener stays registered once.
 */
export function usePosShortcuts(handlers: PosShortcutHandlers): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const targetIsEditable = Boolean(
        target?.closest('input, textarea, select, [contenteditable="true"]'),
      );

      const current = handlersRef.current;
      const action = resolvePosShortcut(
        {
          key: event.key,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          altKey: event.altKey,
          targetIsEditable,
        },
        current.getContext(),
      );

      switch (action.type) {
        case 'focus-scan':
          event.preventDefault();
          current.focusScan();
          break;
        case 'checkout':
          event.preventDefault();
          current.checkout();
          break;
        case 'escape':
          current.escape();
          break;
        case 'adjust-last':
          event.preventDefault();
          current.adjustLast(action.delta);
          break;
        case 'capture-scan':
          event.preventDefault();
          current.captureScan(action.char);
          break;
        default:
          break;
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

export interface PosKeyEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  targetIsEditable: boolean;
}

export interface PosShortcutContext {
  overlayOpen: boolean;
  cartEmpty: boolean;
  submitting: boolean;
}

export type PosShortcutAction =
  | { type: 'focus-scan' }
  | { type: 'checkout' }
  | { type: 'escape' }
  | { type: 'adjust-last'; delta: 1 | -1 }
  | { type: 'capture-scan'; char: string }
  | { type: 'none' };

/**
 * Decides what a key press means at the POS. Keeping this pure makes the
 * keyboard flow testable without a DOM.
 */
export function resolvePosShortcut(
  event: PosKeyEvent,
  context: PosShortcutContext,
): PosShortcutAction {
  if (event.ctrlKey || event.metaKey || event.altKey) return { type: 'none' };

  if (event.key === 'Escape') return { type: 'escape' };
  if (context.overlayOpen) return { type: 'none' };

  switch (event.key) {
    case 'F2':
      return { type: 'focus-scan' };
    case 'F4':
      return !context.cartEmpty && !context.submitting
        ? { type: 'checkout' }
        : { type: 'none' };
  }

  if (event.targetIsEditable) return { type: 'none' };

  if (event.key === '+' || event.key === '-') {
    if (context.cartEmpty) return { type: 'none' };
    return { type: 'adjust-last', delta: event.key === '+' ? 1 : -1 };
  }

  if (event.key.length === 1 && event.key !== ' ') {
    return { type: 'capture-scan', char: event.key };
  }

  return { type: 'none' };
}

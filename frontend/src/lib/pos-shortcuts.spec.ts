import { describe, expect, it } from 'vitest';
import {
  resolvePosShortcut,
  type PosKeyEvent,
  type PosShortcutContext,
} from './pos-shortcuts';

const baseEvent: PosKeyEvent = {
  key: '',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  targetIsEditable: false,
};

const baseContext: PosShortcutContext = {
  overlayOpen: false,
  cartEmpty: false,
  submitting: false,
};

function event(overrides: Partial<PosKeyEvent> = {}): PosKeyEvent {
  return { ...baseEvent, ...overrides };
}

function context(overrides: Partial<PosShortcutContext> = {}): PosShortcutContext {
  return { ...baseContext, ...overrides };
}

describe('resolvePosShortcut', () => {
  it('maps F2 to focusing the scanner', () => {
    expect(resolvePosShortcut(event({ key: 'F2' }), context())).toEqual({
      type: 'focus-scan',
    });
  });

  it('maps F4 to checkout when the cart has items', () => {
    expect(resolvePosShortcut(event({ key: 'F4' }), context())).toEqual({
      type: 'checkout',
    });
  });

  it('ignores F4 with an empty cart or while submitting', () => {
    expect(resolvePosShortcut(event({ key: 'F4' }), context({ cartEmpty: true }))).toEqual({
      type: 'none',
    });
    expect(resolvePosShortcut(event({ key: 'F4' }), context({ submitting: true }))).toEqual({
      type: 'none',
    });
  });

  it('maps Escape to escape', () => {
    expect(resolvePosShortcut(event({ key: 'Escape' }), context())).toEqual({
      type: 'escape',
    });
  });

  it('adjusts the last line with + and - outside inputs', () => {
    expect(resolvePosShortcut(event({ key: '+' }), context())).toEqual({
      type: 'adjust-last',
      delta: 1,
    });
    expect(resolvePosShortcut(event({ key: '-' }), context())).toEqual({
      type: 'adjust-last',
      delta: -1,
    });
  });

  it('ignores + and - inside inputs or with an empty cart', () => {
    expect(
      resolvePosShortcut(event({ key: '+', targetIsEditable: true }), context()),
    ).toEqual({ type: 'none' });
    expect(resolvePosShortcut(event({ key: '-' }), context({ cartEmpty: true }))).toEqual({
      type: 'none',
    });
  });

  it('captures printable characters for the scanner when focus is lost', () => {
    expect(resolvePosShortcut(event({ key: '7' }), context())).toEqual({
      type: 'capture-scan',
      char: '7',
    });
  });

  it('does not capture characters inside inputs', () => {
    expect(
      resolvePosShortcut(event({ key: '7', targetIsEditable: true }), context()),
    ).toEqual({ type: 'none' });
  });

  it('does not capture spaces, Enter, or modifier combos', () => {
    expect(resolvePosShortcut(event({ key: ' ' }), context())).toEqual({ type: 'none' });
    expect(resolvePosShortcut(event({ key: 'Enter' }), context())).toEqual({ type: 'none' });
    expect(resolvePosShortcut(event({ key: 'a', ctrlKey: true }), context())).toEqual({
      type: 'none',
    });
  });

  it('ignores every shortcut except Escape while an overlay is open', () => {
    const overlay = context({ overlayOpen: true });
    expect(resolvePosShortcut(event({ key: 'F2' }), overlay)).toEqual({ type: 'none' });
    expect(resolvePosShortcut(event({ key: 'F4' }), overlay)).toEqual({ type: 'none' });
    expect(resolvePosShortcut(event({ key: '+' }), overlay)).toEqual({ type: 'none' });
    expect(resolvePosShortcut(event({ key: '7' }), overlay)).toEqual({ type: 'none' });
    expect(resolvePosShortcut(event({ key: 'Escape' }), overlay)).toEqual({ type: 'escape' });
  });
});

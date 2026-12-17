import { describe, expect, it } from 'vitest';
import { parseCashShortcut } from './pos-cash-shortcut';

describe('parseCashShortcut', () => {
  it('parses "0*20" as a $20 bill', () => {
    expect(parseCashShortcut('0*20', 345)).toBe(2000);
  });

  it('parses "0*" as the exact total', () => {
    expect(parseCashShortcut('0*', 345)).toBe(345);
  });

  it('accepts spaces, decimals and comma decimals', () => {
    expect(parseCashShortcut('0 * 5.50', 100)).toBe(550);
    expect(parseCashShortcut('0*20,5', 100)).toBe(2050);
  });

  it('returns null for normal product input', () => {
    expect(parseCashShortcut('3*20', 100)).toBeNull();
    expect(parseCashShortcut('agua', 100)).toBeNull();
    expect(parseCashShortcut('00123', 100)).toBeNull();
  });

  it('returns null for a malformed amount', () => {
    expect(parseCashShortcut('0*abc', 100)).toBeNull();
    expect(parseCashShortcut('0*1.234', 100)).toBeNull();
  });
});

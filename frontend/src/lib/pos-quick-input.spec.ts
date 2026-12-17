import { describe, expect, it } from 'vitest';
import { parseQuickInput } from './pos-quick-input';

describe('parseQuickInput', () => {
  it('returns quantity 1 and the trimmed code when there is no prefix', () => {
    expect(parseQuickInput(' 7501234567890 ')).toEqual({
      quantity: 1,
      code: '7501234567890',
    });
  });

  it('parses a "3*" prefix', () => {
    expect(parseQuickInput('3*7501234567890')).toEqual({
      quantity: 3,
      code: '7501234567890',
    });
  });

  it('parses a "12x" prefix with spaces', () => {
    expect(parseQuickInput('12 x ABC-1')).toEqual({ quantity: 12, code: 'ABC-1' });
  });

  it('keeps the code empty when only the prefix is given', () => {
    expect(parseQuickInput('5*')).toEqual({ quantity: 5, code: '' });
  });

  it('treats quantity 0 as 1', () => {
    expect(parseQuickInput('0*123')).toEqual({ quantity: 1, code: '123' });
  });

  it('caps the quantity at 999', () => {
    expect(parseQuickInput('1234*9')).toEqual({ quantity: 999, code: '9' });
  });

  it('does not treat a "*" inside the code as a prefix', () => {
    expect(parseQuickInput('ABC*123')).toEqual({ quantity: 1, code: 'ABC*123' });
  });
});

import { describe, expect, it } from 'vitest';
import { isValidCedula, isValidIdentification, isValidRuc } from '@veltro/shared';

describe('isValidCedula', () => {
  it('accepts a valid Ecuadorian cédula', () => {
    expect(isValidCedula('1710034065')).toBe(true);
  });

  it('rejects a wrong check digit', () => {
    expect(isValidCedula('1710034066')).toBe(false);
  });

  it('rejects an invalid province', () => {
    expect(isValidCedula('0010034065')).toBe(false);
  });

  it('rejects a third digit of 6 or more', () => {
    expect(isValidCedula('1760034065')).toBe(false);
  });

  it('rejects non numeric or wrong length values', () => {
    expect(isValidCedula('171003406')).toBe(false);
    expect(isValidCedula('ABCDEFGHIJ')).toBe(false);
  });
});

describe('isValidRuc', () => {
  it('accepts a natural person RUC (valid cédula + establishment)', () => {
    expect(isValidRuc('1710034065001')).toBe(true);
  });

  it('accepts a private company RUC', () => {
    expect(isValidRuc('1790016919001')).toBe(true);
  });

  it('accepts a public entity RUC', () => {
    expect(isValidRuc('1760011500001')).toBe(true);
  });

  it('rejects a natural person RUC whose cédula is invalid', () => {
    expect(isValidRuc('1710034066001')).toBe(false);
  });

  it('rejects a private company RUC with a wrong check digit', () => {
    expect(isValidRuc('1790016918001')).toBe(false);
  });

  it('rejects unknown third digits', () => {
    expect(isValidRuc('1770016919001')).toBe(false);
  });

  it('rejects wrong length values', () => {
    expect(isValidRuc('171003406500')).toBe(false);
  });
});

describe('isValidIdentification', () => {
  it('routes by identification type', () => {
    expect(isValidIdentification('CEDULA', '1710034065')).toBe(true);
    expect(isValidIdentification('CEDULA', '1790016919001')).toBe(false);
    expect(isValidIdentification('RUC', '1790016919001')).toBe(true);
    expect(isValidIdentification('PASAPORTE', 'AB-12345')).toBe(true);
    expect(isValidIdentification('PASAPORTE', '')).toBe(false);
  });
});

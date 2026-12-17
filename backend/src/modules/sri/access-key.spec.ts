import { buildAccessKey, mod11CheckDigit } from './access-key';

describe('mod11CheckDigit', () => {
  it('calcula el ejemplo oficial de la ficha técnica (41261533 -> 6)', () => {
    expect(mod11CheckDigit('41261533')).toBe(6);
  });

  it('usa 0 cuando el resultado sería 11', () => {
    // 496 % 11 = 1 -> 11 - 1 = 10 -> se usa 1; buscamos un caso con resto 0.
    // Base '49': 9*2 + 4*3 = 30 -> 30 % 11 = 8 -> 3.
    expect(mod11CheckDigit('49')).toBe(3);
    // Base '0': 0 -> resto 0 -> 11 -> 0.
    expect(mod11CheckDigit('0')).toBe(0);
  });

  it('usa 1 cuando el resultado sería 10', () => {
    // 1*2 = 2 -> resto 2 -> 9. 5*2 = 10 -> resto 10 -> 1.
    expect(mod11CheckDigit('5')).toBe(1);
  });

  it('rechaza bases no numéricas', () => {
    expect(() => mod11CheckDigit('12a')).toThrow();
  });
});

describe('buildAccessKey', () => {
  const base = {
    issueDate: new Date(2026, 6, 15), // 15/07/2026
    documentType: '01',
    ruc: '1790012345001',
    environment: 'TEST' as const,
    establishment: '001',
    emissionPoint: '001',
    sequential: 1,
    numericCode: '12345678',
  };

  it('construye 49 dígitos con la composición oficial', () => {
    const key = buildAccessKey(base);
    expect(key).toHaveLength(49);
    expect(key.startsWith('1507202601')).toBe(true); // fecha + tipo
    expect(key.slice(10, 23)).toBe('1790012345001'); // RUC
    expect(key[23]).toBe('1'); // ambiente pruebas
    expect(key.slice(24, 30)).toBe('001001'); // serie
    expect(key.slice(30, 39)).toBe('000000001'); // secuencial
    expect(key.slice(39, 47)).toBe('12345678'); // código numérico
    expect(key[47]).toBe('1'); // tipo emisión
    expect(Number(key[48])).toBe(mod11CheckDigit(key.slice(0, 48)));
  });

  it('usa el código 2 en producción', () => {
    const key = buildAccessKey({ ...base, environment: 'PRODUCTION' });
    expect(key[23]).toBe('2');
  });

  it('rechaza un RUC con longitud incorrecta', () => {
    expect(() => buildAccessKey({ ...base, ruc: '123' })).toThrow(/RUC/);
  });

  it('es determinista para la misma entrada', () => {
    expect(buildAccessKey(base)).toBe(buildAccessKey(base));
  });
});

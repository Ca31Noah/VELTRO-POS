import { describe, expect, it } from 'vitest';
import type { Product } from './types';
import {
  MAX_PARKED_SALES,
  addParkedSale,
  nextParkedLabel,
  readParkedSales,
  removeParkedSale,
  writeParkedSales,
  type ParkedSale,
} from './parked-sales';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

let sequence = 0;

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: `product-${++sequence}`,
    sku: 'SKU-1',
    barcode: null,
    name: 'Agua',
    description: null,
    categoryId: null,
    category: null,
    purchasePrice: 0.3,
    salePrice: 0.5,
    taxRate: 15,
    minStock: 1,
    imageUrl: null,
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    stock: 10,
    stocks: [],
    ...overrides,
  };
}

function makeSale(overrides: Partial<ParkedSale> = {}): ParkedSale {
  return {
    id: `parked-${++sequence}`,
    label: 'Venta #1',
    createdAt: '2026-01-01T00:00:00.000Z',
    items: [{ product: makeProduct(), quantity: 2 }],
    customer: null,
    discount: '',
    ...overrides,
  };
}

describe('parked sales storage', () => {
  it('roundtrips a list through storage', () => {
    const storage = memoryStorage();
    const sales = [makeSale(), makeSale()];
    writeParkedSales(storage, sales);
    expect(readParkedSales(storage)).toEqual(sales);
  });

  it('returns an empty list for corrupted JSON', () => {
    const storage = memoryStorage();
    storage.setItem('veltro:parked-sales', '{not-json');
    expect(readParkedSales(storage)).toEqual([]);
  });

  it('returns an empty list when the stored value is not an array', () => {
    const storage = memoryStorage();
    storage.setItem('veltro:parked-sales', '{"a":1}');
    expect(readParkedSales(storage)).toEqual([]);
  });

  it('drops entries that do not look like a parked sale', () => {
    const storage = memoryStorage();
    storage.setItem('veltro:parked-sales', JSON.stringify([{ nope: true }, makeSale()]));
    expect(readParkedSales(storage)).toHaveLength(1);
  });

  it('removes the storage key when writing an empty list', () => {
    const storage = memoryStorage();
    writeParkedSales(storage, [makeSale()]);
    writeParkedSales(storage, []);
    expect(storage.getItem('veltro:parked-sales')).toBeNull();
  });
});

describe('addParkedSale', () => {
  it('prepends the new sale', () => {
    const first = makeSale();
    const second = makeSale();
    expect(addParkedSale([first], second)).toEqual([second, first]);
  });

  it('caps the list at MAX_PARKED_SALES keeping the newest', () => {
    let list: ParkedSale[] = [];
    for (let index = 0; index < MAX_PARKED_SALES + 2; index += 1) {
      list = addParkedSale(list, makeSale({ label: `Venta #${index + 1}` }));
    }
    expect(list).toHaveLength(MAX_PARKED_SALES);
    expect(list[0].label).toBe(`Venta #${MAX_PARKED_SALES + 2}`);
  });
});

describe('removeParkedSale', () => {
  it('removes by id', () => {
    const keep = makeSale();
    const drop = makeSale();
    expect(removeParkedSale([keep, drop], drop.id)).toEqual([keep]);
  });
});

describe('nextParkedLabel', () => {
  it('starts at #1', () => {
    expect(nextParkedLabel([])).toBe('Venta #1');
  });

  it('uses the highest existing number plus one', () => {
    expect(
      nextParkedLabel([makeSale({ label: 'Venta #2' }), makeSale({ label: 'Venta #5' })]),
    ).toBe('Venta #6');
  });
});

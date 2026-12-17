import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  deleteQueuedSale,
  listQueuedSales,
  putQueuedSale,
  type QueuedSale,
} from './offline-queue';

function makeItem(overrides: Partial<QueuedSale> = {}): QueuedSale {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    userId: 'user-1',
    idempotencyKey: crypto.randomUUID(),
    payload: {
      items: [{ productId: 'product-1', quantity: 2 }],
      paymentMethod: 'CASH',
      cashReceived: 5,
    },
    summary: {
      items: [{ productId: 'product-1', name: 'Agua', quantity: 2, unitPrice: 0.5 }],
      total: 1,
      tax: 0.13,
      customerName: 'Consumidor final',
      paymentMethod: 'CASH',
    },
    status: 'pending',
    attempts: 0,
    lastError: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

beforeEach(async () => {
  for (const item of await listQueuedSales()) {
    await deleteQueuedSale(item.id);
  }
});

describe('cola offline de ventas', () => {
  it('guarda y lista las ventas ordenadas por fecha de creación', async () => {
    await putQueuedSale(makeItem({ id: 'b', createdAt: '2026-01-02T00:00:00.000Z' }));
    await putQueuedSale(makeItem({ id: 'a', createdAt: '2026-01-01T00:00:00.000Z' }));

    const items = await listQueuedSales();

    expect(items.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('actualiza el estado conservando la clave de idempotencia', async () => {
    const item = makeItem();
    await putQueuedSale(item);

    await putQueuedSale({
      ...item,
      status: 'failed',
      attempts: 2,
      lastError: 'Stock insuficiente',
    });

    const [stored] = await listQueuedSales();
    expect(stored.status).toBe('failed');
    expect(stored.attempts).toBe(2);
    expect(stored.lastError).toBe('Stock insuficiente');
    expect(stored.idempotencyKey).toBe(item.idempotencyKey);
  });

  it('elimina una venta de la cola', async () => {
    const item = makeItem();
    await putQueuedSale(item);
    await deleteQueuedSale(item.id);

    expect(await listQueuedSales()).toHaveLength(0);
  });
});

/**
 * Cola local de ventas pendientes (IndexedDB).
 *
 * Cada venta conserva su Idempotency-Key entre reintentos: el servidor la
 * registra una sola vez aunque el dispositivo la reenvíe varias veces.
 */

export interface QueuedSalePayload {
  documentType?: string;
  customerId?: string;
  warehouseId?: string;
  items: { productId: string; quantity: number; discount?: number }[];
  paymentMethod: string;
  cashReceived?: number;
  discount?: number;
  notes?: string;
}

export interface QueuedSaleSummary {
  items: { productId: string; name: string; quantity: number; unitPrice: number }[];
  total: number;
  tax: number;
  customerName: string;
  paymentMethod: string;
}

export type QueuedSaleStatus = 'pending' | 'syncing' | 'failed';

export interface QueuedSale {
  id: string;
  userId: string;
  idempotencyKey: string;
  payload: QueuedSalePayload;
  summary: QueuedSaleSummary;
  status: QueuedSaleStatus;
  attempts: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

const DB_NAME = 'veltro-pos';
const DB_VERSION = 1;
const STORE = 'pending-sales';

let dbPromise: Promise<IDBDatabase> | null = null;

function getDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Este navegador no soporta almacenamiento local (IndexedDB).'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('No se pudo abrir la cola local.'));
  });
  return dbPromise;
}

function run<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return getDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = operation(tx.objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('Error en la cola local.'));
        tx.onabort = () => reject(tx.error ?? new Error('Transacción local abortada.'));
      }),
  );
}

export async function listQueuedSales(): Promise<QueuedSale[]> {
  const items = await run<QueuedSale[]>('readonly', (store) => store.getAll());
  return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function putQueuedSale(item: QueuedSale): Promise<IDBValidKey> {
  return run<IDBValidKey>('readwrite', (store) => store.put(item));
}

export function deleteQueuedSale(id: string): Promise<undefined> {
  return run<undefined>('readwrite', (store) => store.delete(id) as IDBRequest<undefined>);
}

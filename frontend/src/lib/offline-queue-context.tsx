import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from './auth';
import { api, ApiError } from './api';
import {
  deleteQueuedSale,
  listQueuedSales,
  putQueuedSale,
  type QueuedSale,
  type QueuedSalePayload,
  type QueuedSaleSummary,
} from './offline-queue';
import { newId } from './utils';

export interface EnqueueSaleInput {
  idempotencyKey: string;
  payload: QueuedSalePayload;
  summary: QueuedSaleSummary;
}

interface OfflineQueueContextValue {
  pending: QueuedSale[];
  pendingCount: number;
  failedCount: number;
  syncing: boolean;
  lastSyncError: string | null;
  enqueue: (input: EnqueueSaleInput) => Promise<QueuedSale>;
  syncNow: () => Promise<void>;
  retry: (id: string) => Promise<void>;
  discard: (id: string) => Promise<void>;
}

const OfflineQueueContext = createContext<OfflineQueueContextValue | null>(null);

const RETRY_INTERVAL_MS = 30_000;

export function OfflineQueueProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [items, setItems] = useState<QueuedSale[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const syncingRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      setItems(await listQueuedSales());
    } catch {
      // IndexedDB no disponible: la UI avisa al intentar encolar.
    }
  }, []);

  const mine = useMemo(
    () =>
      items
        .filter((item) => item.userId === user?.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [items, user?.id],
  );

  const syncNow = useCallback(async () => {
    if (!user || syncingRef.current) return;
    if (!navigator.onLine) {
      setLastSyncError('Sin conexión de red.');
      return;
    }

    syncingRef.current = true;
    setSyncing(true);
    setLastSyncError(null);
    let synced = 0;

    try {
      const all = await listQueuedSales();
      const queue = all
        .filter((item) => item.userId === user.id && item.status === 'pending')
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

      for (const item of queue) {
        await putQueuedSale({ ...item, status: 'syncing', updatedAt: new Date().toISOString() });
        await refresh();

        try {
          await api.post('/sales', item.payload, { 'Idempotency-Key': item.idempotencyKey });
          await deleteQueuedSale(item.id);
          synced += 1;
        } catch (error) {
          const offline = error instanceof ApiError && error.status === 0;
          const unauthorized = error instanceof ApiError && error.status === 401;
          const message = error instanceof ApiError ? error.message : 'No se pudo sincronizar la venta.';
          await putQueuedSale({
            ...item,
            status: offline || unauthorized ? 'pending' : 'failed',
            attempts: item.attempts + 1,
            lastError: message,
            updatedAt: new Date().toISOString(),
          });
          if (offline || unauthorized) {
            setLastSyncError(message);
            break;
          }
        }
        await refresh();
      }
    } finally {
      syncingRef.current = false;
      setSyncing(false);
      await refresh();
      if (synced > 0) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['sales'] }),
          queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
          queryClient.invalidateQueries({ queryKey: ['products'] }),
          queryClient.invalidateQueries({ queryKey: ['pos-products'] }),
          queryClient.invalidateQueries({ queryKey: ['cash-current'] }),
          queryClient.invalidateQueries({ queryKey: ['inventory-movements'] }),
        ]);
      }
    }
  }, [user, refresh, queryClient]);

  const enqueue = useCallback(
    async (input: EnqueueSaleInput): Promise<QueuedSale> => {
      if (!user) throw new Error('Debe iniciar sesión para guardar la venta.');
      const now = new Date().toISOString();
      const item: QueuedSale = {
        id: newId(),
        userId: user.id,
        idempotencyKey: input.idempotencyKey,
        payload: input.payload,
        summary: input.summary,
        status: 'pending',
        attempts: 0,
        lastError: null,
        createdAt: now,
        updatedAt: now,
      };
      await putQueuedSale(item);
      await refresh();
      return item;
    },
    [user, refresh],
  );

  const retry = useCallback(
    async (id: string) => {
      const item = (await listQueuedSales()).find((candidate) => candidate.id === id);
      if (!item) return;
      await putQueuedSale({
        ...item,
        status: 'pending',
        lastError: null,
        updatedAt: new Date().toISOString(),
      });
      await refresh();
      await syncNow();
    },
    [refresh, syncNow],
  );

  const discard = useCallback(
    async (id: string) => {
      await deleteQueuedSale(id);
      await refresh();
    },
    [refresh],
  );

  // Carga inicial del usuario: recupera items que quedaron a medio sincronizar.
  useEffect(() => {
    if (!user) {
      setItems([]);
      return;
    }
    let cancelled = false;
    const load = async () => {
      const all = await listQueuedSales();
      for (const item of all.filter((candidate) => candidate.status === 'syncing')) {
        await putQueuedSale({ ...item, status: 'pending', updatedAt: new Date().toISOString() });
      }
      if (cancelled) return;
      await refresh();
      if (!cancelled && navigator.onLine) void syncNow();
    };
    void load();
    return () => {
      cancelled = true;
    };
    // Se ejecuta al cambiar de usuario; syncNow/refresh se recrean con él.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Reintento automático al recuperar red y cada 30 s.
  useEffect(() => {
    if (!user) return;
    const onOnline = () => void syncNow();
    window.addEventListener('online', onOnline);
    const timer = setInterval(() => {
      if (navigator.onLine) void syncNow();
    }, RETRY_INTERVAL_MS);
    return () => {
      window.removeEventListener('online', onOnline);
      clearInterval(timer);
    };
  }, [user, syncNow]);

  const value = useMemo<OfflineQueueContextValue>(
    () => ({
      pending: mine,
      pendingCount: mine.length,
      failedCount: mine.filter((item) => item.status === 'failed').length,
      syncing,
      lastSyncError,
      enqueue,
      syncNow,
      retry,
      discard,
    }),
    [mine, syncing, lastSyncError, enqueue, syncNow, retry, discard],
  );

  return <OfflineQueueContext.Provider value={value}>{children}</OfflineQueueContext.Provider>;
}

export function useOfflineQueue(): OfflineQueueContextValue {
  const context = useContext(OfflineQueueContext);
  if (!context) throw new Error('useOfflineQueue debe usarse dentro de OfflineQueueProvider');
  return context;
}

import { useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useOfflineQueue } from '../../lib/offline-queue-context';
import type { QueuedSale } from '../../lib/offline-queue';
import { formatDateTime, formatMoney, paymentMethodLabel } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardHeader } from '../../components/ui/card';
import { ConfirmDialog } from '../../components/ui/confirm';

function statusBadge(status: QueuedSale['status']) {
  switch (status) {
    case 'failed':
      return <Badge tone="danger">Requiere atención</Badge>;
    case 'syncing':
      return <Badge tone="info">Sincronizando</Badge>;
    default:
      return <Badge tone="warning">En espera</Badge>;
  }
}

export function PendingSalesPanel() {
  const { pending, pendingCount, failedCount, syncing, lastSyncError, syncNow, retry, discard } =
    useOfflineQueue();
  const [toDiscard, setToDiscard] = useState<QueuedSale | null>(null);
  const [discarding, setDiscarding] = useState(false);

  if (pendingCount === 0) return null;

  return (
    <Card className="border-amber-200 dark:border-amber-500/20">
      <CardHeader
        title={`Ventas pendientes (${pendingCount})`}
        subtitle={
          failedCount > 0
            ? `${failedCount} con error: revisa el mensaje antes de reintentar`
            : 'Se sincronizan automáticamente al recuperar la conexión'
        }
        action={
          <Button variant="outline" size="sm" loading={syncing} onClick={() => void syncNow()}>
            <RefreshCw className="h-3.5 w-3.5" /> Sincronizar
          </Button>
        }
      />

      {lastSyncError && (
        <div className="flex items-center gap-2 border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800 dark:border-amber-500/10 dark:bg-amber-500/10 dark:text-amber-300">
          <WifiOff className="h-3.5 w-3.5" /> {lastSyncError}
        </div>
      )}

      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {pending.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {formatMoney(item.summary.total)} · {paymentMethodLabel(item.summary.paymentMethod)}
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {item.summary.items.reduce((sum, line) => sum + line.quantity, 0)} unidades ·{' '}
                {item.summary.customerName} · {formatDateTime(item.createdAt)}
              </p>
              {item.lastError && (
                <p className="mt-0.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {item.lastError}
                  {item.attempts > 1 ? ` (${item.attempts} intentos)` : ''}
                </p>
              )}
            </div>
            {statusBadge(item.status)}
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={item.status === 'syncing'}
                onClick={() => void retry(item.id)}
              >
                Reintentar
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                onClick={() => setToDiscard(item)}
                disabled={item.status === 'syncing' || syncing}
              >
                Descartar
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={Boolean(toDiscard)}
        onClose={() => setToDiscard(null)}
        onConfirm={() => {
          if (!toDiscard) return;
          setDiscarding(true);
          void discard(toDiscard.id).finally(() => {
            setDiscarding(false);
            setToDiscard(null);
          });
        }}
        title="Descartar venta pendiente"
        message={`La venta de ${formatMoney(toDiscard?.summary.total ?? 0)} se eliminará de este dispositivo y NO se registrará en el sistema. Esta acción no se puede deshacer.`}
        confirmLabel="Descartar venta"
        loading={discarding}
      />
    </Card>
  );
}

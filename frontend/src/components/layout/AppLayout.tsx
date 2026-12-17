import { Link, Outlet } from 'react-router-dom';
import { CloudOff } from 'lucide-react';
import { useOfflineQueue } from '../../lib/offline-queue-context';
import { useOnlineStatus } from '../../lib/use-online-status';
import { Topbar } from './Topbar';

export function AppLayout() {
  const online = useOnlineStatus();
  const { pendingCount, syncing, syncNow } = useOfflineQueue();

  return (
    <div className="flex min-h-screen flex-col">
      <Topbar />

      {pendingCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300 sm:px-6">
          <CloudOff className="h-4 w-4" />
          {pendingCount} venta{pendingCount === 1 ? '' : 's'} pendiente
          {pendingCount === 1 ? '' : 's'} de sincronizar
          {syncing && <span className="opacity-70">· sincronizando…</span>}
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => void syncNow()}
              disabled={syncing}
              className="rounded-md border border-amber-300 px-2 py-1 font-semibold transition hover:bg-amber-100 disabled:opacity-60 dark:border-amber-500/30 dark:hover:bg-amber-500/10"
            >
              Sincronizar
            </button>
            <Link
              to="/pos"
              className="rounded-md px-2 py-1 font-semibold underline-offset-2 hover:underline"
            >
              Ver
            </Link>
          </div>
        </div>
      )}

      {!online && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300 sm:px-6">
          Sin conexión de red. Las ventas se guardan en la cola local; las demás
          operaciones requieren conexión con el servidor.
        </div>
      )}

      <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        <Outlet />
      </main>
    </div>
  );
}

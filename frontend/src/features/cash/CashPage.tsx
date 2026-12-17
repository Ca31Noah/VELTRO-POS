import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Banknote,
  Calculator,
  CheckCircle2,
  LockKeyhole,
  Plus,
  Wallet,
} from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import type { CashCurrent, CashSessionRow, Paginated, Warehouse } from '../../lib/types';
import { formatDateTime, formatMoney } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardHeader } from '../../components/ui/card';
import { Field, Input, Select, Textarea } from '../../components/ui/field';
import { Modal } from '../../components/ui/modal';
import { PageHeader } from '../../components/ui/page-header';
import { EmptyState, LoadingBlock, Pagination, Table } from '../../components/ui/table';

const PAGE_SIZE = 10;

const MOVEMENT_LABELS: Record<string, string> = {
  OPENING: 'Apertura',
  IN: 'Ingreso',
  OUT: 'Retiro',
  SALE: 'Venta',
  EXPENSE: 'Gasto',
  SALE_VOID: 'Anulación',
};

function movementTone(type: string): 'success' | 'info' | 'warning' | 'danger' | 'brand' | 'neutral' {
  switch (type) {
    case 'SALE':
      return 'success';
    case 'IN':
      return 'info';
    case 'OUT':
      return 'warning';
    case 'EXPENSE':
      return 'danger';
    case 'OPENING':
      return 'brand';
    default:
      return 'neutral';
  }
}

function signedAmount(type: string, amount: number): number {
  return type === 'OUT' || type === 'EXPENSE' || type === 'SALE_VOID' ? -amount : amount;
}

export function CashPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [openingAmount, setOpeningAmount] = useState('0');
  const [warehouseId, setWarehouseId] = useState('');
  const [openNotes, setOpenNotes] = useState('');

  const [movementType, setMovementType] = useState<'IN' | 'OUT' | 'EXPENSE'>('IN');
  const [movementAmount, setMovementAmount] = useState('');
  const [movementDescription, setMovementDescription] = useState('');
  const [movementModal, setMovementModal] = useState(false);

  const [closeModal, setCloseModal] = useState(false);
  const [closingAmount, setClosingAmount] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [closeResult, setCloseResult] = useState<{
    expected: number;
    counted: number;
    difference: number;
  } | null>(null);

  const { data: current, isLoading: currentLoading } = useQuery({
    queryKey: ['cash-current'],
    queryFn: () => api.get<CashCurrent | null>('/cash/current'),
  });

  const { data: sessions, isLoading: sessionsLoading } = useQuery({
    queryKey: ['cash-sessions', page],
    queryFn: () => api.get<Paginated<CashSessionRow>>(`/cash/sessions?page=${page}&pageSize=${PAGE_SIZE}`),
  });

  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => api.get<Warehouse[]>('/inventory/warehouses'),
  });

  async function invalidate(...keys: string[]) {
    await Promise.all(keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
  }

  async function openCash(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/cash/open', {
        openingAmount: Number(openingAmount),
        warehouseId: warehouseId || undefined,
        notes: openNotes.trim() || undefined,
      });
      setOpeningAmount('0');
      setOpenNotes('');
      await invalidate('cash-current', 'cash-sessions', 'dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo abrir la caja');
    } finally {
      setBusy(false);
    }
  }

  async function addMovement(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/cash/movements', {
        type: movementType,
        amount: Number(movementAmount),
        description: movementDescription.trim(),
      });
      setMovementAmount('');
      setMovementDescription('');
      setMovementModal(false);
      await invalidate('cash-current', 'cash-sessions', 'dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo registrar el movimiento');
    } finally {
      setBusy(false);
    }
  }

  async function closeCash(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<{
        session: { difference: number; expectedAmount: number; closingAmount: number };
      }>('/cash/close', { closingAmount: Number(closingAmount), notes: closeNotes.trim() || undefined });
      setCloseResult({
        expected: result.session.expectedAmount,
        counted: result.session.closingAmount,
        difference: result.session.difference,
      });
      setClosingAmount('');
      setCloseNotes('');
      setCloseModal(false);
      await invalidate('cash-current', 'cash-sessions', 'dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo cerrar la caja');
    } finally {
      setBusy(false);
    }
  }

  const expected = current?.summary.expected ?? 0;
  const differenceCents = Math.round((Number(closingAmount || 0) - expected) * 100);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Caja"
        description="Apertura, movimientos del turno y arqueo de cierre."
        actions={
          current ? (
            <>
              <Button variant="outline" onClick={() => setMovementModal(true)}>
                <Plus className="h-4 w-4" /> Movimiento
              </Button>
              <Button variant="danger" onClick={() => setCloseModal(true)}>
                <LockKeyhole className="h-4 w-4" /> Cerrar caja
              </Button>
            </>
          ) : undefined
        }
      />

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400">
          {error}
        </div>
      )}

      {closeResult && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-emerald-200 p-4 dark:border-emerald-500/20">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-500" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Caja cerrada correctamente</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Contado {formatMoney(closeResult.counted)} · Esperado {formatMoney(closeResult.expected)}
              </p>
            </div>
          </div>
          <Badge tone={closeResult.difference === 0 ? 'success' : closeResult.difference > 0 ? 'warning' : 'danger'}>
            Diferencia {formatMoney(closeResult.difference)}
          </Badge>
        </Card>
      )}

      {currentLoading ? (
        <LoadingBlock label="Consultando caja…" />
      ) : current ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Apertura</p>
              <p className="mt-1 text-xl font-bold tabular-nums">{formatMoney(current.summary.opening)}</p>
              <p className="text-[11px] text-slate-500">{formatDateTime(current.session.openedAt)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Ventas en efectivo</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatMoney(current.summary.sales)}
              </p>
              <p className="text-[11px] text-slate-500">
                Ingresos {formatMoney(current.summary.income)} · Retiros {formatMoney(current.summary.withdrawals)}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Egresos y anulaciones</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {formatMoney(current.summary.expenses + current.summary.voids)}
              </p>
              <p className="text-[11px] text-slate-500">
                Gastos {formatMoney(current.summary.expenses)} · Anulado {formatMoney(current.summary.voids)}
              </p>
            </Card>
            <Card className="border-brand-200 bg-brand-50/60 p-4 dark:border-brand-500/20 dark:bg-brand-500/10">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">
                Efectivo esperado
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-brand-800 dark:text-brand-200">
                {formatMoney(current.summary.expected)}
              </p>
              <p className="text-[11px] text-brand-700/70 dark:text-brand-300/70">
                {current.summary.movements} movimientos
              </p>
            </Card>
          </div>

          <Card>
            <CardHeader title="Movimientos del turno" subtitle="Desde la apertura hasta ahora" />
            {current.movements.length === 0 ? (
              <EmptyState title="Sin movimientos" description="La apertura es el primer movimiento." />
            ) : (
              <Table>
                <thead className="border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="th-base">Hora</th>
                    <th className="th-base">Tipo</th>
                    <th className="th-base">Descripción</th>
                    <th className="th-base text-right">Monto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {current.movements.map((movement) => (
                    <tr key={movement.id}>
                      <td className="td-base whitespace-nowrap">{formatDateTime(movement.createdAt)}</td>
                      <td className="td-base">
                        <Badge tone={movementTone(movement.type)}>
                          {MOVEMENT_LABELS[movement.type] ?? movement.type}
                        </Badge>
                      </td>
                      <td className="td-base">{movement.description}</td>
                      <td
                        className={
                          signedAmount(movement.type, movement.amount) < 0
                            ? 'td-base text-right font-semibold tabular-nums text-rose-600 dark:text-rose-400'
                            : 'td-base text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {formatMoney(signedAmount(movement.type, movement.amount))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      ) : (
        <Card className="max-w-xl">
          <CardHeader
            title="Abrir caja"
            subtitle="Registra el fondo inicial para empezar a cobrar en efectivo."
          />
          <form onSubmit={openCash} className="space-y-4 p-5">
            <Field label="Fondo de apertura (USD)" required>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={openingAmount}
                onChange={(event) => setOpeningAmount(event.target.value)}
                required
              />
            </Field>
            <Field label="Bodega" hint="Opcional: bodega asociada al turno.">
              <Select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}>
                <option value="">Sin bodega específica</option>
                {warehouses
                  .filter((warehouse) => warehouse.active)
                  .map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Notas">
              <Textarea
                value={openNotes}
                onChange={(event) => setOpenNotes(event.target.value)}
                placeholder="Observaciones de apertura (opcional)"
              />
            </Field>
            <Button type="submit" loading={busy}>
              <Wallet className="h-4 w-4" /> Abrir caja
            </Button>
          </form>
        </Card>
      )}

      <Card>
        <CardHeader title="Historial de cajas" subtitle="Turnos cerrados y abiertos" />
        {sessionsLoading ? (
          <LoadingBlock />
        ) : !sessions || sessions.data.length === 0 ? (
          <EmptyState title="Sin historial" description="Aquí aparecerán tus turnos de caja." />
        ) : (
          <>
            <Table>
              <thead className="border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="th-base">Apertura</th>
                  <th className="th-base hidden md:table-cell">Usuario</th>
                  <th className="th-base">Estado</th>
                  <th className="th-base text-right">Inicial</th>
                  <th className="th-base text-right hidden sm:table-cell">Esperado</th>
                  <th className="th-base text-right hidden sm:table-cell">Contado</th>
                  <th className="th-base text-right">Diferencia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {sessions.data.map((session) => (
                  <tr key={session.id}>
                    <td className="td-base whitespace-nowrap">{formatDateTime(session.openedAt)}</td>
                    <td className="td-base hidden md:table-cell">{session.user.name}</td>
                    <td className="td-base">
                      <Badge tone={session.status === 'OPEN' ? 'success' : 'neutral'}>
                        {session.status === 'OPEN' ? 'Abierta' : 'Cerrada'}
                      </Badge>
                    </td>
                    <td className="td-base text-right tabular-nums">{formatMoney(session.openingAmount)}</td>
                    <td className="td-base hidden text-right tabular-nums sm:table-cell">
                      {session.expectedAmount === null ? '—' : formatMoney(session.expectedAmount)}
                    </td>
                    <td className="td-base hidden text-right tabular-nums sm:table-cell">
                      {session.closingAmount === null ? '—' : formatMoney(session.closingAmount)}
                    </td>
                    <td className="td-base text-right">
                      {session.difference === null ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <Badge tone={session.difference === 0 ? 'success' : session.difference > 0 ? 'warning' : 'danger'}>
                          {formatMoney(session.difference)}
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination meta={sessions.meta} onPageChange={setPage} />
          </>
        )}
      </Card>

      <Modal
        open={movementModal}
        onClose={() => setMovementModal(false)}
        title="Movimiento de caja"
        description="Ingresos, retiros o gastos del turno actual."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setMovementModal(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button type="submit" form="cash-movement-form" loading={busy}>
              Registrar
            </Button>
          </>
        }
      >
        <form id="cash-movement-form" onSubmit={addMovement} className="space-y-4">
          <Field label="Tipo" required>
            <Select
              value={movementType}
              onChange={(event) => setMovementType(event.target.value as 'IN' | 'OUT' | 'EXPENSE')}
            >
              <option value="IN">Ingreso de efectivo</option>
              <option value="OUT">Retiro de efectivo</option>
              <option value="EXPENSE">Gasto</option>
            </Select>
          </Field>
          <Field label="Monto (USD)" required>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={movementAmount}
              onChange={(event) => setMovementAmount(event.target.value)}
              required
            />
          </Field>
          <Field label="Descripción" required>
            <Input
              value={movementDescription}
              onChange={(event) => setMovementDescription(event.target.value)}
              placeholder="Ej. Pago de transporte"
              required
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={closeModal}
        onClose={() => setCloseModal(false)}
        title="Cerrar caja"
        description="Cuenta el efectivo físico y registra el arqueo."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setCloseModal(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button type="submit" form="cash-close-form" variant="danger" loading={busy}>
              Confirmar cierre
            </Button>
          </>
        }
      >
        <form id="cash-close-form" onSubmit={closeCash} className="space-y-4">
          <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-950/60">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Esperado</p>
              <p className="text-lg font-bold tabular-nums">{formatMoney(expected)}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Diferencia</p>
              <p
                className={
                  differenceCents === 0
                    ? 'text-lg font-bold tabular-nums text-slate-600 dark:text-slate-300'
                    : differenceCents > 0
                      ? 'text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400'
                      : 'text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400'
                }
              >
                {formatMoney(differenceCents / 100)}
              </p>
            </div>
          </div>
          <Field label="Efectivo contado (USD)" required>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={closingAmount}
              onChange={(event) => setClosingAmount(event.target.value)}
              required
              autoFocus
            />
          </Field>
          <Field label="Notas del cierre">
            <Textarea
              value={closeNotes}
              onChange={(event) => setCloseNotes(event.target.value)}
              placeholder="Justificación de diferencias (opcional)"
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}

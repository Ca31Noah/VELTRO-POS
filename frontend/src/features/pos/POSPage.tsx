import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeftRight,
  Banknote,
  CreditCard,
  FileText,
  Minus,
  MoreHorizontal,
  Package,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Receipt,
  ScanLine,
  ShoppingCart,
  Trash2,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { DocumentType, fromCents, toCents } from '@veltro/shared';
import { api, ApiError } from '../../lib/api';
import type { CashCurrent, Customer, Paginated, Product, Sale } from '../../lib/types';
import {
  formatDateTime,
  formatMoney,
  newId,
  newIdempotencyKey,
  paymentMethodLabel,
} from '../../lib/utils';
import { useOfflineQueue } from '../../lib/offline-queue-context';
import { useOnlineStatus } from '../../lib/use-online-status';
import type { QueuedSale } from '../../lib/offline-queue';
import { parseQuickInput } from '../../lib/pos-quick-input';
import { parseCashShortcut } from '../../lib/pos-cash-shortcut';
import { computeCartTotals, computeLineTotals } from '../../lib/pos-totals';
import {
  addParkedSale,
  nextParkedLabel,
  readParkedSales,
  removeParkedSale,
  writeParkedSales,
  type ParkedSale,
} from '../../lib/parked-sales';
import { playCheckoutSuccess, playScanError, playScanSuccess } from '../../lib/pos-feedback';
import { usePosShortcuts } from '../../lib/use-pos-shortcuts';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { ConfirmDialog } from '../../components/ui/confirm';
import { Input } from '../../components/ui/field';
import { Modal } from '../../components/ui/modal';
import { PageHeader } from '../../components/ui/page-header';
import { Spinner } from '../../components/ui/table';
import { CustomerPicker } from './CustomerPicker';
import { PendingSalesPanel } from './PendingSalesPanel';
import { ReceiptModal } from './ReceiptModal';
import { SaleConfirmModal } from './SaleConfirmModal';
import type { CartItem } from './types';

const PAYMENT_METHODS = [
  { value: 'CASH', label: 'Efectivo', icon: Banknote },
  { value: 'CARD', label: 'Tarjeta', icon: CreditCard },
  { value: 'TRANSFER', label: 'Transferencia', icon: ArrowLeftRight },
  { value: 'OTHER', label: 'Otro', icon: MoreHorizontal },
] as const;

function parkedSaleTotal(sale: ParkedSale): number {
  return sale.items.reduce(
    (sum, item) => sum + toCents(item.product.salePrice) * item.quantity,
    0,
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

function cartLine(item: CartItem) {
  return computeLineTotals({
    salePrice: item.product.salePrice,
    quantity: item.quantity,
    discount: item.discount,
    taxRate: item.product.taxRate,
  });
}

export function POSPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const { enqueue } = useOfflineQueue();

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [queryError, setQueryError] = useState<string | null>(null);
  const queryRef = useRef<HTMLInputElement>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [documentType, setDocumentType] = useState<DocumentType>('CONSUMIDOR_FINAL');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>('CASH');
  const [cashReceived, setCashReceived] = useState('');
  const [globalDiscount, setGlobalDiscount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const [queuedSale, setQueuedSale] = useState<QueuedSale | null>(null);
  const idempotencyRef = useRef(newIdempotencyKey());

  const [soundEnabled, setSoundEnabled] = useState(
    () => window.localStorage.getItem('veltro:pos-sound') !== 'off',
  );
  const [parked, setParked] = useState<ParkedSale[]>(() => readParkedSales(window.localStorage));
  const [clearConfirm, setClearConfirm] = useState(false);
  const [parkedToDiscard, setParkedToDiscard] = useState<ParkedSale | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: products, isLoading: productsLoading } = useQuery({
    queryKey: ['pos-products', debouncedQuery],
    queryFn: () =>
      api.get<Paginated<Product>>(
        `/products?pageSize=24&active=true&search=${encodeURIComponent(debouncedQuery)}`,
      ),
    enabled: debouncedQuery.length > 0,
  });

  const { data: cash, isSuccess: cashLoaded } = useQuery({
    queryKey: ['cash-current'],
    queryFn: () => api.get<CashCurrent | null>('/cash/current'),
  });

  const totals = useMemo(
    () =>
      computeCartTotals(
        cart.map((item) => ({
          salePrice: item.product.salePrice,
          quantity: item.quantity,
          discount: item.discount,
          taxRate: item.product.taxRate,
        })),
        globalDiscount,
      ),
    [cart, globalDiscount],
  );

  const receivedCents = toCents(Number(cashReceived) || 0);
  const changeCents = receivedCents - totals.totalCents;
  const cashRequired = paymentMethod === 'CASH';
  const customerRequired = documentType === 'FACTURA';
  const canCheckout = cart.length > 0 && (!customerRequired || customer !== null);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  function addProduct(product: Product, quantity = 1) {
    setError(null);
    if (product.stock <= 0) {
      setError(`"${product.name}" no tiene stock disponible.`);
      playScanError(soundEnabled);
      return;
    }
    const existing = cart.find((item) => item.product.id === product.id);
    const currentQuantity = existing?.quantity ?? 0;
    if (currentQuantity + quantity > product.stock) {
      setError(`Stock máximo alcanzado para "${product.name}" (${product.stock}).`);
      playScanError(soundEnabled);
      return;
    }
    if (existing) {
      setCart((current) =>
        current.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + quantity }
            : item,
        ),
      );
    } else {
      setCart((current) => [...current, { product, quantity, discount: '' }]);
    }
    playScanSuccess(soundEnabled);
  }

  function changeQuantity(productId: string, delta: number) {
    setCart((current) =>
      current
        .map((item) => {
          if (item.product.id !== productId) return item;
          const next = Math.min(Math.max(item.quantity + delta, 0), item.product.stock);
          return { ...item, quantity: next };
        })
        .filter((item) => item.quantity > 0),
    );
  }

  function changeLineDiscount(productId: string, value: string) {
    setCart((current) =>
      current.map((item) =>
        item.product.id === productId ? { ...item, discount: value } : item,
      ),
    );
  }

  function removeLine(productId: string) {
    setCart((current) => current.filter((item) => item.product.id !== productId));
  }

  function resetSale() {
    setCart([]);
    setGlobalDiscount('');
    setCashReceived('');
    setCustomer(null);
    setQueryError(null);
    idempotencyRef.current = newIdempotencyKey();
  }

  /**
   * Un solo campo para escáner y búsqueda: Enter intenta el código de barras
   * exacto y, si no existe, agrega el primer resultado de la búsqueda.
   */
  async function onQuerySubmit(event: FormEvent) {
    event.preventDefault();
    setQueryError(null);

    // Atajo de cobro: "0*" (total exacto) o "0*20" (billete de $20).
    if (cart.length > 0) {
      const cashCents = parseCashShortcut(query, totals.totalCents);
      if (cashCents !== null) {
        setQuery('');
        setError(null);
        setPaymentMethod('CASH');
        setCashReceived(fromCents(cashCents).toString());
        if (online && cashLoaded && !cash) {
          setError('Debe abrir la caja antes de cobrar en efectivo.');
          return;
        }
        if (cashCents < totals.totalCents) {
          setError('El efectivo recibido es menor que el total.');
          return;
        }
        void submitSale({ paymentMethod: 'CASH', cashReceivedCents: cashCents });
        return;
      }
    }

    const { quantity, code } = parseQuickInput(query);
    if (!code) return;
    try {
      const product = await api.get<Product>(`/products/barcode/${encodeURIComponent(code)}`);
      addProduct(product, quantity);
      setQuery('');
    } catch (err) {
      const first = products?.data.find((product) => product.stock > 0);
      if (first) {
        addProduct(first);
        setQuery('');
        return;
      }
      setQueryError(err instanceof ApiError ? err.message : 'Producto no encontrado');
      playScanError(soundEnabled);
    } finally {
      queryRef.current?.focus();
    }
  }

  function tryOpenConfirm() {
    if (!canCheckout) return;
    setError(null);
    if (cashRequired && online && cashLoaded && !cash) {
      setError('Debe abrir la caja antes de cobrar en efectivo.');
      return;
    }
    if (cashRequired && receivedCents < totals.totalCents) {
      setError('El efectivo recibido es menor que el total.');
      return;
    }
    setConfirmOpen(true);
  }

  async function submitSale(override?: {
    paymentMethod?: string;
    cashReceivedCents?: number;
  }) {
    if (cart.length === 0) return;
    setError(null);

    const method = override?.paymentMethod ?? paymentMethod;
    const paidCents = override?.cashReceivedCents ?? receivedCents;

    const payload = {
      documentType,
      customerId: documentType === 'FACTURA' ? customer?.id : undefined,
      items: cart.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
        discount: Number(item.discount) > 0 ? Number(item.discount) : undefined,
      })),
      paymentMethod: method,
      cashReceived: method === 'CASH' ? fromCents(paidCents) : undefined,
      discount: totals.globalDiscountCents > 0 ? fromCents(totals.globalDiscountCents) : undefined,
    };

    setSubmitting(true);
    try {
      const sale = await api.post<Sale>('/sales', payload, {
        'Idempotency-Key': idempotencyRef.current,
      });

      setReceipt(sale);
      setConfirmOpen(false);
      resetSale();
      playCheckoutSuccess(soundEnabled);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pos-products'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: ['cash-current'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory-movements'] }),
      ]);
    } catch (err) {
      // Sin conexión con el servidor local: se encola con la MISMA clave de idempotencia.
      if (err instanceof ApiError && err.status === 0) {
        try {
          const queued = await enqueue({
            idempotencyKey: idempotencyRef.current,
            payload,
            summary: {
              items: cart.map((item) => ({
                productId: item.product.id,
                name: item.product.name,
                quantity: item.quantity,
                unitPrice: item.product.salePrice,
              })),
              total: fromCents(totals.totalCents),
              tax: fromCents(totals.taxCents),
              customerName: customer?.name ?? 'Consumidor final',
              paymentMethod,
            },
          });
          setQueuedSale(queued);
          setConfirmOpen(false);
          resetSale();
        } catch {
          setError(
            'No se pudo guardar la venta en la cola local. El carrito se mantiene: intenta de nuevo.',
          );
        }
        return;
      }
      setConfirmOpen(false);
      setError(err instanceof ApiError ? err.message : 'No se pudo registrar la venta');
    } finally {
      setSubmitting(false);
    }
  }

  function toggleSound() {
    setSoundEnabled((current) => {
      const next = !current;
      window.localStorage.setItem('veltro:pos-sound', next ? 'on' : 'off');
      return next;
    });
  }

  function clearCart() {
    setCart([]);
    setGlobalDiscount('');
    setCashReceived('');
    setClearConfirm(false);
  }

  function parkCurrentSale() {
    if (cart.length === 0) return;
    const sale: ParkedSale = {
      id: newId(),
      label: nextParkedLabel(parked),
      createdAt: new Date().toISOString(),
      items: cart.map((item) => ({ product: item.product, quantity: item.quantity })),
      customer,
      discount: globalDiscount,
    };
    const next = addParkedSale(parked, sale);
    setParked(next);
    writeParkedSales(window.localStorage, next);
    setCart([]);
    setCustomer(null);
    setGlobalDiscount('');
    setCashReceived('');
    setError(null);
    queryRef.current?.focus();
  }

  function resumeParkedSale(sale: ParkedSale) {
    if (cart.length > 0) return;
    setCart(
      sale.items.map((item) => ({ product: item.product, quantity: item.quantity, discount: '' })),
    );
    setCustomer(sale.customer);
    setGlobalDiscount(sale.discount);
    const next = removeParkedSale(parked, sale.id);
    setParked(next);
    writeParkedSales(window.localStorage, next);
    queryRef.current?.focus();
  }

  function discardParkedSale(sale: ParkedSale) {
    const next = removeParkedSale(parked, sale.id);
    setParked(next);
    writeParkedSales(window.localStorage, next);
  }

  usePosShortcuts({
    getContext: () => ({
      overlayOpen: Boolean(
        receipt || queuedSale || confirmOpen || clearConfirm || parkedToDiscard,
      ),
      cartEmpty: cart.length === 0,
      submitting,
    }),
    focusScan: () => queryRef.current?.focus(),
    checkout: () => tryOpenConfirm(),
    escape: () => {
      if (receipt) {
        setReceipt(null);
        return;
      }
      if (queuedSale) {
        setQueuedSale(null);
        return;
      }
      if (confirmOpen) {
        setConfirmOpen(false);
        return;
      }
      if (parkedToDiscard) {
        setParkedToDiscard(null);
        return;
      }
      if (clearConfirm) {
        setClearConfirm(false);
        return;
      }
      if (query) {
        setQuery('');
        setQueryError(null);
        return;
      }
      if (cart.length > 0) setClearConfirm(true);
    },
    adjustLast: (delta) => {
      const last = cart[cart.length - 1];
      if (last) changeQuantity(last.product.id, delta);
    },
    captureScan: (char) => {
      setQuery((current) => current + char);
      queryRef.current?.focus();
    },
  });

  return (
    <div className="space-y-4 xl:flex xl:h-[calc(100vh-6.5rem)] xl:flex-col xl:gap-4 xl:space-y-0 xl:overflow-hidden">
      <PageHeader
        title="Punto de venta"
        description="Escanea o busca, cobra y listo."
        actions={
          <>
            <Badge tone={cash ? 'success' : 'warning'}>
              <Wallet className="h-3 w-3" /> {cash ? 'Caja abierta' : 'Caja cerrada'}
            </Badge>
            <Button variant="outline" size="sm" onClick={() => navigate('/cash')}>
              Gestionar caja
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Silenciar sonidos' : 'Activar sonidos'}
              title={soundEnabled ? 'Silenciar sonidos' : 'Activar sonidos'}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </Button>
          </>
        }
      />

      <PendingSalesPanel />

      {parked.length > 0 && (
        <Card className="max-h-40 overflow-auto p-4">
          <div className="flex items-center gap-2">
            <PauseCircle className="h-4 w-4 text-brand-600" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Ventas en espera ({parked.length})
            </h2>
            <span className="hidden text-xs text-slate-400 sm:inline">
              {cart.length > 0
                ? '· vacía o aparca el carrito actual para recuperar otra'
                : '· recupera una venta cuando quieras'}
            </span>
          </div>
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
            {parked.map((sale) => (
              <li key={sale.id} className="flex flex-wrap items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {sale.label} · {formatMoney(fromCents(parkedSaleTotal(sale)))}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {sale.items.reduce((sum, item) => sum + item.quantity, 0)} unidades ·{' '}
                    {sale.customer ? `${sale.customer.name} · ` : ''}
                    {formatDateTime(sale.createdAt)}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={cart.length > 0}
                  title={
                    cart.length > 0
                      ? 'Vacía o aparca el carrito actual primero'
                      : 'Recuperar esta venta'
                  }
                  onClick={() => resumeParkedSale(sale)}
                >
                  <PlayCircle className="h-3.5 w-3.5" /> Recuperar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                  onClick={() => setParkedToDiscard(sale)}
                  aria-label={`Eliminar ${sale.label}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-4 xl:min-h-0 xl:flex-1 xl:grid-cols-[300px_minmax(0,1fr)]">
        {/* Panel izquierdo: comprobante, cliente, pago y efectivo */}
        <Card className="flex h-fit flex-col gap-4 p-4 xl:h-auto xl:min-h-0 xl:overflow-y-auto">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Tipo de comprobante
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setDocumentType(DocumentType.CONSUMIDOR_FINAL);
                  setCustomer(null);
                }}
                className={
                  documentType === DocumentType.CONSUMIDOR_FINAL
                    ? 'relative flex flex-col items-center gap-1.5 rounded-xl border-[1.5px] border-emerald-500 bg-emerald-50 px-2 py-3 text-[11px] font-semibold leading-tight text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                    : 'relative flex flex-col items-center gap-1.5 rounded-xl border-[1.5px] border-slate-200 px-2 py-3 text-[11px] font-medium leading-tight text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:text-slate-400'
                }
              >
                {documentType === DocumentType.CONSUMIDOR_FINAL && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[9px] text-white">
                    ✓
                  </span>
                )}
                <Receipt className="h-6 w-6" />
                Consumidor final
              </button>
              <button
                type="button"
                onClick={() => setDocumentType(DocumentType.FACTURA)}
                className={
                  documentType === DocumentType.FACTURA
                    ? 'relative flex flex-col items-center gap-1.5 rounded-xl border-[1.5px] border-emerald-500 bg-emerald-50 px-2 py-3 text-[11px] font-semibold leading-tight text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                    : 'relative flex flex-col items-center gap-1.5 rounded-xl border-[1.5px] border-slate-200 px-2 py-3 text-[11px] font-medium leading-tight text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:text-slate-400'
                }
              >
                {documentType === DocumentType.FACTURA && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[9px] text-white">
                    ✓
                  </span>
                )}
                <FileText className="h-6 w-6" />
                Factura electrónica
              </button>
            </div>
          </div>

          {customerRequired && (
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Cliente (cédula o RUC)
              </p>
              <CustomerPicker customer={customer} onChange={setCustomer} />
            </div>
          )}

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Método de pago
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {PAYMENT_METHODS.map((method) => (
                <button
                  key={method.value}
                  type="button"
                  onClick={() => setPaymentMethod(method.value)}
                  className={
                    paymentMethod === method.value
                      ? 'flex items-center justify-center gap-1.5 rounded-lg border border-brand-500 bg-brand-50 px-2 py-2 text-[11px] font-semibold text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                      : 'flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2 py-2 text-[11px] font-medium text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:text-slate-400'
                  }
                >
                  <method.icon className="h-3.5 w-3.5" />
                  {method.label}
                </button>
              ))}
            </div>
          </div>

          {cashRequired && (
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Efectivo recibido
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  className="mt-1"
                  placeholder="0.00"
                  value={cashReceived}
                  onChange={(event) => setCashReceived(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      tryOpenConfirm();
                    }
                  }}
                />
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[totals.totalCents, 500, 1000, 2000, 5000].map((cents, index) => (
                  <button
                    key={`${cents}-${index}`}
                    type="button"
                    onClick={() => setCashReceived(String(fromCents(cents)))}
                    className="rounded-md border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {index === 0 ? 'Exacto' : `$${fromCents(cents).toFixed(0)}`}
                  </button>
                ))}
              </div>
              <div className="mt-1.5 flex justify-between text-xs">
                <span className="text-slate-500">{changeCents >= 0 ? 'Cambio' : 'Falta'}</span>
                <span
                  className={
                    changeCents >= 0
                      ? 'font-semibold tabular-nums text-emerald-600 dark:text-emerald-400'
                      : 'font-semibold tabular-nums text-rose-600 dark:text-rose-400'
                  }
                >
                  {formatMoney(Math.abs(changeCents) / 100)}
                </span>
              </div>
            </div>
          )}
        </Card>

        {/* Centro: escáner/búsqueda unificados + carrito */}
        <div className="flex min-h-0 flex-col gap-3">
          <Card className="p-2">
            <form onSubmit={onQuerySubmit} className="flex items-center gap-1.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white">
                <ScanLine className="h-4 w-4" />
              </span>
              <Input
                ref={queryRef}
                className="h-9 py-1.5"
                placeholder="Escanea un código de barras o busca un producto…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                autoFocus
              />
              <Button type="submit" variant="outline" size="sm">
                Agregar
              </Button>
            </form>
            {queryError && (
              <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                {queryError}
              </p>
            )}
            <p className="mt-1 truncate text-[9px] text-slate-400 dark:text-slate-500">
              F2 escanear · F4 cobrar · +/− cantidad · Esc cancelar · 3*código = cantidad ·
              0*20 = cobro rápido
            </p>
          </Card>

          {debouncedQuery.length > 0 && (
            <Card className="max-h-48 overflow-auto">
              {productsLoading ? (
                <div className="flex justify-center py-8">
                  <Spinner />
                </div>
              ) : !products || products.data.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  Ningún producto coincide con la búsqueda.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {products.data.map((product) => (
                    <li
                      key={product.id}
                      className="flex items-center gap-3 bg-brand-50/40 px-4 py-2 dark:bg-brand-500/5"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 text-[10px] font-black text-white">
                        {product.imageUrl ? (
                          <img src={product.imageUrl} alt="" className="h-full w-full object-cover" />
                        ) : (
                          initials(product.name)
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                          {product.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Cód: {product.barcode ?? product.sku} · Stock: {product.stock}
                        </p>
                      </div>
                      <span className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatMoney(product.salePrice)}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={product.stock <= 0}
                        onClick={() => addProduct(product)}
                      >
                        <Plus className="h-3.5 w-3.5" /> Agregar
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <Card className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <ShoppingCart className="h-4 w-4 text-brand-600" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Carrito de venta
              </h2>
              <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
                {cartCount} {cartCount === 1 ? 'producto' : 'productos'}
              </span>
              {cart.length > 0 && (
                <div className="ml-auto flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={parkCurrentSale}
                    title="Guardar la venta y atender otra"
                  >
                    <PauseCircle className="h-3.5 w-3.5" /> Aparcar
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setClearConfirm(true)}>
                    Vaciar
                  </Button>
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-auto">
              {cart.length === 0 ? (
                <div className="py-16 text-center">
                  <ShoppingCart className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
                  <p className="mt-2 text-sm font-medium text-slate-500 dark:text-slate-400">
                    El carrito está vacío
                  </p>
                  <p className="text-xs text-slate-400">
                    Escanea un código o busca un producto para empezar.
                  </p>
                </div>
              ) : (
                <table className="w-full min-w-[720px]">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-slate-50 dark:bg-slate-900">
                      {['Producto', 'Código', 'Precio', 'Cant.', 'Desc.', 'Impuestos', 'Subtotal', 'Acciones'].map(
                        (heading) => (
                          <th
                            key={heading}
                            className="whitespace-nowrap border-b border-slate-200 px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400"
                          >
                            {heading}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {cart.map((item) => {
                      const line = cartLine(item);
                      return (
                        <tr
                          key={item.product.id}
                          className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-3 py-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 text-[10px] font-black text-white">
                                {item.product.imageUrl ? (
                                  <img
                                    src={item.product.imageUrl}
                                    alt=""
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  initials(item.product.name)
                                )}
                              </span>
                              <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                                {item.product.name}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                            {item.product.sku}
                          </td>
                          <td className="px-3 py-2 text-xs tabular-nums text-slate-600 dark:text-slate-300">
                            {formatMoney(item.product.salePrice)}
                          </td>
                          <td className="px-3 py-2">
                            <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                              <button
                                type="button"
                                onClick={() => changeQuantity(item.product.id, -1)}
                                className="h-7 w-7 bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                aria-label="Quitar una unidad"
                              >
                                <Minus className="mx-auto h-3 w-3" />
                              </button>
                              <span className="w-7 text-center text-xs font-bold tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => changeQuantity(item.product.id, 1)}
                                className="h-7 w-7 bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                aria-label="Agregar una unidad"
                              >
                                <Plus className="mx-auto h-3 w-3" />
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <Input
                              id={`discount-${item.product.id}`}
                              type="number"
                              min="0"
                              step="0.01"
                              className="h-8 w-20 text-right"
                              placeholder="0.00"
                              value={item.discount}
                              onChange={(event) =>
                                changeLineDiscount(item.product.id, event.target.value)
                              }
                            />
                          </td>
                          <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                            {item.product.taxRate}%
                          </td>
                          <td className="px-3 py-2 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                            {formatMoney(fromCents(line.netCents))}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  document.getElementById(`discount-${item.product.id}`)?.focus()
                                }
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-brand-600 hover:bg-brand-50 dark:border-slate-700 dark:hover:bg-brand-500/10"
                                title="Editar descuento"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeLine(item.product.id)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-rose-500 hover:bg-rose-50 dark:border-slate-700 dark:hover:bg-rose-500/10"
                                title="Eliminar"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="flex justify-end p-2">
              <div className="w-full max-w-[340px] space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-900/60">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span>Subtotal</span>
                  <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                    {formatMoney(fromCents(totals.baseCents))}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span>Descuentos</span>
                  <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                    -{formatMoney(fromCents(totals.lineDiscountCents + totals.globalDiscountCents))}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span>Descuento global</span>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    className="h-7 w-20 text-right"
                    placeholder="0.00"
                    value={globalDiscount}
                    onChange={(event) => setGlobalDiscount(event.target.value)}
                  />
                </div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span>Impuestos (IVA)</span>
                  <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                    {formatMoney(fromCents(totals.taxCents))}
                  </span>
                </div>
                {error && (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400">
                    <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                    {error}
                  </div>
                )}
                <div className="flex items-center justify-between rounded-lg bg-brand-700 px-2.5 py-1.5 text-white">
                  <span className="text-xs font-bold">Total</span>
                  <span className="text-base font-black tabular-nums">
                    {formatMoney(fromCents(totals.totalCents))}
                  </span>
                </div>
                <Button className="w-full" disabled={!canCheckout} onClick={tryOpenConfirm}>
                  Finalizar venta
                </Button>
                {!canCheckout && cart.length > 0 && customerRequired && !customer && (
                  <p className="text-center text-[10px] text-slate-400">
                    Identifica al cliente para emitir factura electrónica.
                  </p>
                )}
              </div>
            </div>
          </Card>
        </div>
      </div>

      <SaleConfirmModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void submitSale()}
        submitting={submitting}
        items={cart}
        totals={totals}
        documentType={documentType}
        customer={customer}
        paymentMethod={paymentMethod}
        cashReceived={cashReceived}
        changeCents={changeCents}
      />

      <ReceiptModal sale={receipt} onClose={() => setReceipt(null)} />

      <Modal
        open={Boolean(queuedSale)}
        onClose={() => setQueuedSale(null)}
        title="Venta guardada en cola"
        description="Se enviará automáticamente al recuperar la conexión."
        size="sm"
        footer={<Button onClick={() => setQueuedSale(null)}>Entendido</Button>}
      >
        {queuedSale && (
          <div className="space-y-3 text-sm">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/20 dark:bg-amber-500/10">
              <p className="font-semibold text-amber-900 dark:text-amber-300">
                {formatMoney(queuedSale.summary.total)} ·{' '}
                {paymentMethodLabel(queuedSale.summary.paymentMethod)}
              </p>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                {queuedSale.summary.items.reduce((sum, line) => sum + line.quantity, 0)} unidades ·{' '}
                {queuedSale.summary.customerName}
              </p>
            </div>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              La venta conserva su clave de idempotencia: el servidor no la registrará dos veces
              aunque se reintente. Puedes verla y gestionarla en “Ventas pendientes”.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              El total mostrado es una estimación del dispositivo; el servidor recalcula precios e
              impuestos al sincronizar.
            </p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={clearConfirm}
        onClose={() => setClearConfirm(false)}
        onConfirm={clearCart}
        title="Vaciar carrito"
        message="Se quitarán todos los productos del carrito actual. Esta acción no se puede deshacer."
        confirmLabel="Vaciar carrito"
      />

      <ConfirmDialog
        open={Boolean(parkedToDiscard)}
        onClose={() => setParkedToDiscard(null)}
        onConfirm={() => {
          if (parkedToDiscard) discardParkedSale(parkedToDiscard);
          setParkedToDiscard(null);
        }}
        title="Eliminar venta en espera"
        message={`${parkedToDiscard?.label ?? 'La venta'} se eliminará de este dispositivo y no podrá recuperarse.`}
        confirmLabel="Eliminar venta"
      />
    </div>
  );
}

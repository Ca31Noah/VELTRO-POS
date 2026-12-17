import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../../lib/api';
import type { Paginated, Product, Warehouse } from '../../lib/types';
import { Button } from '../../components/ui/button';
import { Field, Input, Select, Textarea } from '../../components/ui/field';
import { Modal } from '../../components/ui/modal';

interface MovementModalProps {
  open: boolean;
  warehouses: Warehouse[];
  onClose: () => void;
}

const TYPES = [
  { value: 'ENTRY', label: 'Entrada (compra / ingreso)' },
  { value: 'EXIT', label: 'Salida (merma / retiro)' },
  { value: 'ADJUSTMENT', label: 'Ajuste (existencia absoluta)' },
];

export function MovementModal({ open, warehouses, onClose }: MovementModalProps) {
  const queryClient = useQueryClient();
  const [productId, setProductId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [type, setType] = useState('ENTRY');
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { data: products } = useQuery({
    queryKey: ['products-for-select'],
    queryFn: () => api.get<Paginated<Product>>('/products?pageSize=100&active=true'),
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    setProductId('');
    setType('ENTRY');
    setQuantity('1');
    setNote('');
    setWarehouseId(warehouses.find((w) => w.isDefault)?.id ?? warehouses[0]?.id ?? '');
  }, [open, warehouses]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post('/inventory/movements', {
        productId,
        warehouseId,
        type,
        quantity: Number(quantity),
        note: note.trim() || undefined,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['inventory-stock'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory-movements'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory-low'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo registrar el movimiento');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Registrar movimiento de inventario"
      description="Entradas, salidas y ajustes quedan en el kardex."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="movement-form" loading={saving}>
            Registrar
          </Button>
        </>
      }
    >
      <form id="movement-form" onSubmit={onSubmit} className="space-y-4">
        <Field label="Producto" required>
          <Select value={productId} onChange={(event) => setProductId(event.target.value)} required>
            <option value="">Seleccione un producto…</option>
            {products?.data.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} · {product.sku} · stock {product.stock}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Bodega" required>
          <Select
            value={warehouseId}
            onChange={(event) => setWarehouseId(event.target.value)}
            required
          >
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tipo de movimiento" required>
          <Select value={type} onChange={(event) => setType(event.target.value)}>
            {TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label={type === 'ADJUSTMENT' ? 'Nueva existencia' : 'Cantidad'}
          required
          hint={type === 'ADJUSTMENT' ? 'El stock quedará exactamente en este valor.' : undefined}
        >
          <Input
            type="number"
            min={type === 'ADJUSTMENT' ? 0 : 1}
            step="1"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            required
          />
        </Field>
        <Field label="Nota">
          <Textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Motivo del movimiento (opcional)"
          />
        </Field>
        {error && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

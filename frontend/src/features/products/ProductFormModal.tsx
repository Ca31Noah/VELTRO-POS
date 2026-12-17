import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../../lib/api';
import type { Category, Product } from '../../lib/types';
import { Button } from '../../components/ui/button';
import { Field, Input, Select } from '../../components/ui/field';
import { Modal } from '../../components/ui/modal';

interface ProductFormModalProps {
  open: boolean;
  product: Product | null;
  categories: Category[];
  onClose: () => void;
}

interface FormState {
  sku: string;
  barcode: string;
  name: string;
  description: string;
  categoryId: string;
  purchasePrice: string;
  salePrice: string;
  taxRate: string;
  minStock: string;
  imageUrl: string;
  active: boolean;
}

const emptyForm: FormState = {
  sku: '',
  barcode: '',
  name: '',
  description: '',
  categoryId: '',
  purchasePrice: '0',
  salePrice: '0',
  taxRate: '15',
  minStock: '0',
  imageUrl: '',
  active: true,
};

export function ProductFormModal({ open, product, categories, onClose }: ProductFormModalProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(
      product
        ? {
            sku: product.sku,
            barcode: product.barcode ?? '',
            name: product.name,
            description: product.description ?? '',
            categoryId: product.categoryId ?? '',
            purchasePrice: String(product.purchasePrice),
            salePrice: String(product.salePrice),
            taxRate: String(product.taxRate),
            minStock: String(product.minStock),
            imageUrl: product.imageUrl ?? '',
            active: product.active,
          }
        : emptyForm,
    );
  }, [open, product]);

  const update =
    (key: keyof FormState) =>
    (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const value =
        event.target instanceof HTMLInputElement && event.target.type === 'checkbox'
          ? event.target.checked
          : event.target.value;
      setForm((current) => ({ ...current, [key]: value }));
    };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        sku: form.sku.trim(),
        barcode: form.barcode.trim(),
        name: form.name.trim(),
        description: form.description.trim() || null,
        categoryId: form.categoryId || null,
        purchasePrice: Number(form.purchasePrice),
        salePrice: Number(form.salePrice),
        taxRate: Number(form.taxRate),
        minStock: Number(form.minStock),
        imageUrl: form.imageUrl.trim() || null,
        active: form.active,
      };
      if (product) await api.patch(`/products/${product.id}`, payload);
      else await api.post('/products', payload);

      await queryClient.invalidateQueries({ queryKey: ['products'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar el producto');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product ? 'Editar producto' : 'Nuevo producto'}
      description="Los precios son finales al consumidor (incluyen IVA)."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="product-form" loading={saving}>
            {product ? 'Guardar cambios' : 'Crear producto'}
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" required>
          <Input value={form.name} onChange={update('name')} required placeholder="Ej. Agua 500 ml" />
        </Field>
        <Field label="Código interno (SKU)" required>
          <Input value={form.sku} onChange={update('sku')} required placeholder="PROD-001" />
        </Field>
        <Field label="Código de barras">
          <Input value={form.barcode} onChange={update('barcode')} placeholder="7861001000011" />
        </Field>
        <Field label="Categoría">
          <Select value={form.categoryId} onChange={update('categoryId')}>
            <option value="">Sin categoría</option>
            {categories
              .filter((category) => category.active)
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Precio de compra (USD)" required>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={form.purchasePrice}
            onChange={update('purchasePrice')}
            required
          />
        </Field>
        <Field label="Precio de venta (USD)" required>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={form.salePrice}
            onChange={update('salePrice')}
            required
          />
        </Field>
        <Field label="IVA (%)" hint="0 para productos exentos.">
          <Input
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={form.taxRate}
            onChange={update('taxRate')}
          />
        </Field>
        <Field label="Stock mínimo" hint="Genera alertas de reposición.">
          <Input
            type="number"
            min="0"
            step="1"
            value={form.minStock}
            onChange={update('minStock')}
          />
        </Field>
        <Field label="Descripción" className="sm:col-span-2">
          <Input value={form.description} onChange={update('description')} placeholder="Detalle opcional" />
        </Field>
        <Field
          label="URL de imagen"
          className="sm:col-span-2"
          hint="Imagen del producto (opcional). La subida de archivos se incorporará con el almacenamiento local."
        >
          <Input value={form.imageUrl} onChange={update('imageUrl')} placeholder="https://…" />
        </Field>

        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 sm:col-span-2">
          <input
            type="checkbox"
            checked={form.active}
            onChange={update('active')}
            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          Producto activo (visible en el punto de venta)
        </label>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400 sm:col-span-2">
            {error}
          </div>
        )}
      </form>
    </Modal>
  );
}

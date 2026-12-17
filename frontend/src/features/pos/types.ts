import type { Product } from '../../lib/types';

export interface CartItem {
  product: Product;
  quantity: number;
  /** Descuento de la línea en dólares, tal como se escribe en el input. */
  discount: string;
}

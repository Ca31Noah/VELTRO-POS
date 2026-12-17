import type { Customer, Product } from './types';

export interface ParkedSaleItem {
  product: Product;
  quantity: number;
}

export interface ParkedSale {
  id: string;
  label: string;
  createdAt: string;
  items: ParkedSaleItem[];
  customer: Customer | null;
  discount: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const PARKED_SALES_KEY = 'veltro:parked-sales';
export const MAX_PARKED_SALES = 20;

function isParkedSale(value: unknown): value is ParkedSale {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<ParkedSale>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.label === 'string' &&
    typeof candidate.createdAt === 'string' &&
    Array.isArray(candidate.items)
  );
}

export function readParkedSales(storage: StorageLike): ParkedSale[] {
  try {
    const raw = storage.getItem(PARKED_SALES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isParkedSale).slice(0, MAX_PARKED_SALES);
  } catch {
    return [];
  }
}

export function writeParkedSales(storage: StorageLike, sales: ParkedSale[]): void {
  if (sales.length === 0) {
    storage.removeItem(PARKED_SALES_KEY);
    return;
  }
  storage.setItem(PARKED_SALES_KEY, JSON.stringify(sales.slice(0, MAX_PARKED_SALES)));
}

export function addParkedSale(sales: ParkedSale[], sale: ParkedSale): ParkedSale[] {
  return [sale, ...sales].slice(0, MAX_PARKED_SALES);
}

export function removeParkedSale(sales: ParkedSale[], id: string): ParkedSale[] {
  return sales.filter((sale) => sale.id !== id);
}

export function nextParkedLabel(sales: ParkedSale[]): string {
  let highest = 0;
  for (const sale of sales) {
    const match = /#(\d+)\s*$/.exec(sale.label);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `Venta #${highest + 1}`;
}

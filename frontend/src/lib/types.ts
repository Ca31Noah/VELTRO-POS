import type { PaginationMeta, Role } from '@veltro/shared';

export type { PaginationMeta, Role };

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  createdAt: string;
}

export interface Paginated<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface Category {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { products: number };
}

export interface Product {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  description: string | null;
  categoryId: string | null;
  category: { id: string; name: string } | null;
  purchasePrice: number;
  salePrice: number;
  taxRate: number;
  minStock: number;
  imageUrl: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  stock: number;
  stocks: { warehouseId: string; quantity: number }[];
}

export interface Customer {
  id: string;
  identificationType: string;
  identification: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  active: boolean;
  createdAt: string;
  sales?: { id: string; number: string; total: number; status: string; createdAt: string }[];
}

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  isDefault: boolean;
  active: boolean;
  createdAt: string;
}

export interface StockRow {
  id: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  lowStock: boolean;
  product: {
    id: string;
    name: string;
    sku: string;
    barcode: string | null;
    minStock: number;
    salePrice: number;
    category: { name: string } | null;
  };
  warehouse: { id: string; name: string; code: string };
}

export interface LowStockRow {
  id: string;
  name: string;
  sku: string;
  stock: number;
  minStock: number;
  deficit: number;
}

export interface Movement {
  id: string;
  type: string;
  quantity: number;
  previousStock: number;
  newStock: number;
  reference: string | null;
  note: string | null;
  createdAt: string;
  product: { id: string; name: string; sku: string };
  warehouse: { id: string; name: string };
  user: { id: string; name: string } | null;
}

export interface SaleItem {
  id: string;
  productId: string | null;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  subtotal: number;
  total: number;
}

export interface Sale {
  id: string;
  number: string;
  documentType: string;
  customerId: string | null;
  customer: { id: string; name: string; identification: string } | null;
  user: { id: string; name: string };
  warehouse: { id: string; name: string };
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod: string;
  cashReceived: number | null;
  change: number | null;
  status: string;
  notes: string | null;
  createdAt: string;
  items: SaleItem[];
  sriInvoice?: {
    id: string;
    status: string;
    authorizationNumber: string | null;
  } | null;
}

export interface CashMovement {
  id: string;
  type: string;
  amount: number;
  description: string;
  createdAt: string;
  sale?: { id: string; number: string } | null;
}

export interface CashSummary {
  opening: number;
  sales: number;
  income: number;
  expenses: number;
  withdrawals: number;
  voids: number;
  expected: number;
  movements: number;
}

export interface CashCurrent {
  session: {
    id: string;
    openingAmount: number;
    openedAt: string;
    status: string;
    notes: string | null;
  };
  movements: CashMovement[];
  summary: CashSummary;
}

export interface CashSessionRow {
  id: string;
  openingAmount: number;
  closingAmount: number | null;
  expectedAmount: number | null;
  difference: number | null;
  status: string;
  openedAt: string;
  closedAt: string | null;
  user: { id: string; name: string };
  summary: CashSummary;
}

export interface BusinessSettings {
  id: string;
  businessName: string;
  tradeName: string | null;
  ruc: string;
  address: string;
  phone: string | null;
  email: string | null;
  logoUrl: string | null;
  defaultTaxRate: number;
  currency: string;
  sriEnvironment: 'TEST' | 'PRODUCTION';
  establishmentCode: string;
  emissionPointCode: string;
  sriAccountingRequired: boolean;
  sriContributorSpecial: string | null;
  sriCertificateSubject: string | null;
  sriCertificateExpiresAt: string | null;
  sriCertificateUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SriStatus =
  | 'PENDING'
  | 'SIGNED'
  | 'SENT'
  | 'RECEIVED'
  | 'AUTHORIZED'
  | 'REJECTED'
  | 'ERROR';

export interface SriInvoice {
  id: string;
  saleId: string;
  accessKey: string;
  status: SriStatus;
  environment: string;
  establishment: string;
  emissionPoint: string;
  sequential: string;
  authorizationNumber: string | null;
  authorizedAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  attempts: number;
  lastAttemptAt: string | null;
  createdAt: string;
  updatedAt: string;
  hasXml: boolean;
  sale: {
    id: string;
    number: string;
    total: number;
    createdAt: string;
    customer: { id: string; name: string; identification: string } | null;
  };
}

export interface SriStatusInfo {
  environment: 'TEST' | 'PRODUCTION';
  rucConfigured: boolean;
  ruc: string;
  legalName: string;
  establishment: string;
  emissionPoint: string;
  certificate: {
    configured: boolean;
    subject: string | null;
    expiresAt: string | null;
  };
}

export interface DashboardData {
  salesToday: { count: number; total: number };
  salesMonth: { count: number; total: number };
  productsCount: number;
  customersCount: number;
  lowStockCount: number;
  cash: { open: boolean; sessionId?: string; openedAt?: string; openingAmount?: number };
  chart: { date: string; total: number; count: number }[];
  recentSales: {
    id: string;
    number: string;
    total: number;
    paymentMethod: string;
    createdAt: string;
    customer: string;
    seller: string;
  }[];
}

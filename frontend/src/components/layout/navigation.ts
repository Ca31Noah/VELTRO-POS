import {
  Boxes,
  FileText,
  LayoutDashboard,
  Package,
  ReceiptText,
  Settings,
  ShoppingCart,
  Tags,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const navigation: NavSection[] = [
  {
    title: 'Operación',
    items: [
      { to: '/dashboard', label: 'Inicio', icon: LayoutDashboard },
      { to: '/pos', label: 'Punto de venta', icon: ShoppingCart },
      { to: '/sales', label: 'Ventas', icon: ReceiptText },
      { to: '/cash', label: 'Caja', icon: Wallet },
      { to: '/sri', label: 'Facturación SRI', icon: FileText },
    ],
  },
  {
    title: 'Catálogo',
    items: [
      { to: '/products', label: 'Productos', icon: Package },
      { to: '/categories', label: 'Categorías', icon: Tags },
      { to: '/inventory', label: 'Inventario', icon: Boxes },
      { to: '/customers', label: 'Clientes', icon: Users },
    ],
  },
  {
    title: 'Administración',
    items: [
      { to: '/users', label: 'Usuarios', icon: UserCog, adminOnly: true },
      { to: '/settings', label: 'Configuración', icon: Settings, adminOnly: true },
    ],
  },
];

export function getPageTitle(pathname: string): string {
  const all = navigation.flatMap((section) => section.items);
  return (
    all.find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`))?.label ??
    'VELTRO POS'
  );
}

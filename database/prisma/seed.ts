/**
 * Datos de demostración de VELTRO POS.
 * Nunca se ejecuta en producción: NODE_ENV=production lo omite.
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    console.log('Seed omitido: no se cargan datos de demostración en producción.');
    return;
  }

  const rounds = Number(process.env.BCRYPT_ROUNDS ?? 10);
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@veltro.local').toLowerCase();
  const sellerEmail = (process.env.SEED_SELLER_EMAIL ?? 'vendedor@veltro.local').toLowerCase();

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      name: 'Administrador',
      email: adminEmail,
      passwordHash: await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD ?? 'Admin123!', rounds),
      role: 'ADMIN',
    },
  });

  await prisma.user.upsert({
    where: { email: sellerEmail },
    update: {},
    create: {
      name: 'Vendedor',
      email: sellerEmail,
      passwordHash: await bcrypt.hash(process.env.SEED_SELLER_PASSWORD ?? 'Vendedor123!', rounds),
      role: 'SELLER',
    },
  });

  const warehouse = await prisma.warehouse.upsert({
    where: { code: 'PRINCIPAL' },
    update: {},
    create: { name: 'Bodega principal', code: 'PRINCIPAL', isDefault: true },
  });

  const categoryNames: Record<string, string> = {
    General: 'Productos generales',
    Bebidas: 'Bebidas y líquidos',
    Snacks: 'Snacks y alimentos',
    Aseo: 'Aseo y limpieza',
    Ferreteria: 'Ferretería y herramientas',
  };

  const categories: Record<string, { id: string }> = {};
  for (const [name, description] of Object.entries(categoryNames)) {
    categories[name] = await prisma.category.upsert({
      where: { name },
      update: {},
      create: { name, description },
    });
  }

  const demoProducts = [
    { sku: 'DEMO-001', barcode: '7861001000011', name: 'Agua sin gas 500 ml', category: 'Bebidas', purchasePrice: 0.25, salePrice: 0.5, taxRate: 0, minStock: 12, quantity: 120 },
    { sku: 'DEMO-002', barcode: '7861001000028', name: 'Gaseosa 1.5 L', category: 'Bebidas', purchasePrice: 0.8, salePrice: 1.25, taxRate: 15, minStock: 10, quantity: 60 },
    { sku: 'DEMO-003', barcode: '7861001000035', name: 'Papas fritas 45 g', category: 'Snacks', purchasePrice: 0.4, salePrice: 0.75, taxRate: 15, minStock: 15, quantity: 80 },
    { sku: 'DEMO-004', barcode: '7861001000042', name: 'Galletas de chocolate', category: 'Snacks', purchasePrice: 0.3, salePrice: 0.6, taxRate: 15, minStock: 20, quantity: 90 },
    { sku: 'DEMO-005', barcode: '7861001000059', name: 'Jabón de tocador', category: 'Aseo', purchasePrice: 0.35, salePrice: 0.7, taxRate: 15, minStock: 10, quantity: 45 },
    { sku: 'DEMO-006', barcode: '7861001000066', name: 'Detergente 1 kg', category: 'Aseo', purchasePrice: 1.6, salePrice: 2.5, taxRate: 15, minStock: 8, quantity: 25 },
    { sku: 'DEMO-007', barcode: '7861001000073', name: 'Destornillador plano', category: 'Ferreteria', purchasePrice: 1.2, salePrice: 2.2, taxRate: 15, minStock: 5, quantity: 18 },
    { sku: 'DEMO-008', barcode: '7861001000080', name: 'Cinta aislante', category: 'Ferreteria', purchasePrice: 0.5, salePrice: 1, taxRate: 15, minStock: 6, quantity: 30 },
  ];

  for (const demo of demoProducts) {
    const product = await prisma.product.upsert({
      where: { sku: demo.sku },
      update: {},
      create: {
        sku: demo.sku,
        barcode: demo.barcode,
        name: demo.name,
        categoryId: categories[demo.category].id,
        purchasePrice: demo.purchasePrice,
        salePrice: demo.salePrice,
        taxRate: demo.taxRate,
        minStock: demo.minStock,
      },
    });

    await prisma.stock.upsert({
      where: {
        productId_warehouseId: { productId: product.id, warehouseId: warehouse.id },
      },
      update: {},
      create: {
        productId: product.id,
        warehouseId: warehouse.id,
        quantity: demo.quantity,
      },
    });
  }

  await prisma.customer.upsert({
    where: { identification: '9999999999999' },
    update: {},
    create: {
      identificationType: 'CONSUMIDOR_FINAL',
      identification: '9999999999999',
      name: 'Consumidor final',
    },
  });

  await prisma.customer.upsert({
    where: { identification: '0102030405' },
    update: {},
    create: {
      identificationType: 'CEDULA',
      identification: '0102030405',
      name: 'Cliente de demostración',
      email: 'cliente@demo.local',
      phone: '0999999999',
      address: 'Cuenca, Ecuador',
    },
  });

  await prisma.businessSettings.upsert({
    where: { id: 'main' },
    update: {},
    create: {
      id: 'main',
      businessName: 'VELTRO POS Demo',
      tradeName: 'Minimarket Demo',
      ruc: '0102030405001',
      address: 'Cuenca, Ecuador',
      phone: '072000000',
      email: 'negocio@demo.local',
    },
  });

  await prisma.documentSequence.upsert({
    where: { key: 'SALE' },
    update: {},
    create: { key: 'SALE', value: 0 },
  });

  console.log('Seed completado.');
  console.log(`  Administrador: ${adminEmail} / ${process.env.SEED_ADMIN_PASSWORD ?? 'Admin123!'}`);
  console.log(`  Vendedor:      ${sellerEmail} / ${process.env.SEED_SELLER_PASSWORD ?? 'Vendedor123!'}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

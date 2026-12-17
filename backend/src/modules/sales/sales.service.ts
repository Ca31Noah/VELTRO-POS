import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { fromCents, toCents } from '@veltro/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.module';
import { paginationArgs, paginationMeta } from '../../common/dto/pagination.dto';
import { InventoryService } from '../inventory/inventory.service';
import { SriService } from '../sri/sri.service';
import { calculateSale } from './sale-calculator';
import { resolveSaleCustomer } from './sale-customer';
import type { CreateSaleDto, QuerySalesDto } from './dto';

const saleInclude = {
  items: true,
  customer: { select: { id: true, name: true, identification: true } },
  user: { select: { id: true, name: true } },
  warehouse: { select: { id: true, name: true } },
  sriInvoice: { select: { id: true, status: true, authorizationNumber: true } },
} satisfies Prisma.SaleInclude;

type SaleWithRelations = Prisma.SaleGetPayload<{ include: typeof saleInclude }>;

function toSaleDto(sale: SaleWithRelations) {
  return {
    ...sale,
    subtotal: Number(sale.subtotal),
    discount: Number(sale.discount),
    tax: Number(sale.tax),
    total: Number(sale.total),
    cashReceived: sale.cashReceived === null ? null : Number(sale.cashReceived),
    change: sale.change === null ? null : Number(sale.change),
    items: sale.items.map((item) => ({
      ...item,
      unitPrice: Number(item.unitPrice),
      discount: Number(item.discount),
      taxRate: Number(item.taxRate),
      taxAmount: Number(item.taxAmount),
      subtotal: Number(item.subtotal),
      total: Number(item.total),
    })),
  };
}

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly audit: AuditService,
    private readonly sri: SriService,
  ) {}

  async create(dto: CreateSaleDto, userId: string, idempotencyKey?: string) {
    if (idempotencyKey) {
      const existing = await this.prisma.sale.findUnique({
        where: { idempotencyKey },
        include: saleInclude,
      });
      if (existing) return toSaleDto(existing);
    }

    const warehouse = await this.inventory.resolveDefaultWarehouse(dto.warehouseId);

    const documentType = dto.documentType ?? 'CONSUMIDOR_FINAL';
    const customer = dto.customerId
      ? await this.prisma.customer.findUnique({ where: { id: dto.customerId } })
      : null;
    const customerId = resolveSaleCustomer(documentType, dto.customerId, customer);

    const productIds = [...new Set(dto.items.map((item) => item.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, active: true },
    });
    const productsById = new Map(products.map((p) => [p.id, p]));
    for (const item of dto.items) {
      if (!productsById.has(item.productId)) {
        throw new BadRequestException('Uno de los productos no existe o está inactivo');
      }
    }

    const lineInputs = dto.items.map((item) => {
      const product = productsById.get(item.productId)!;
      return {
        product,
        quantity: item.quantity,
        unitPriceCents: toCents(product.salePrice.toString()),
        discountCents: toCents(item.discount ?? 0),
        taxRate: Number(product.taxRate),
      };
    });

    const totals = calculateSale(
      lineInputs.map(({ unitPriceCents, quantity, discountCents, taxRate }) => ({
        unitPriceCents,
        quantity,
        discountCents,
        taxRate,
      })),
      toCents(dto.discount ?? 0),
    );

    let cashReceived: number | undefined;
    let change: number | undefined;
    if (dto.paymentMethod === 'CASH') {
      if (dto.cashReceived === undefined) {
        throw new BadRequestException('Debe indicar el efectivo recibido');
      }
      const receivedCents = toCents(dto.cashReceived);
      if (receivedCents < totals.totalCents) {
        throw new BadRequestException('El efectivo recibido es menor que el total de la venta');
      }
      cashReceived = fromCents(receivedCents);
      change = fromCents(receivedCents - totals.totalCents);
    }

    try {
      const sale = await this.prisma.$transaction(async (tx) => {
        const cashSession =
          dto.paymentMethod === 'CASH'
            ? await tx.cashSession.findFirst({
                where: { userId, status: 'OPEN' },
                orderBy: { openedAt: 'desc' },
              })
            : null;

        if (dto.paymentMethod === 'CASH' && !cashSession) {
          throw new BadRequestException('Debe abrir la caja antes de registrar ventas en efectivo');
        }

        const sequence = await tx.documentSequence.upsert({
          where: { key: 'SALE' },
          update: { value: { increment: 1 } },
          create: { key: 'SALE', value: 1 },
        });
        const number = `V-${String(sequence.value).padStart(8, '0')}`;

        const created = await tx.sale.create({
          data: {
            number,
            idempotencyKey: idempotencyKey ?? null,
            documentType,
            customerId,
            userId,
            warehouseId: warehouse.id,
            subtotal: fromCents(totals.subtotalCents),
            discount: fromCents(totals.lineDiscountCents + totals.globalDiscountCents),
            tax: fromCents(totals.taxCents),
            total: fromCents(totals.totalCents),
            paymentMethod: dto.paymentMethod,
            cashReceived,
            change,
            notes: dto.notes?.trim(),
            items: {
              create: lineInputs.map((line, index) => {
                const lineTotals = totals.lines[index];
                const product = line.product;
                return {
                  productId: product.id,
                  productName: product.name,
                  sku: product.sku,
                  quantity: line.quantity,
                  unitPrice: fromCents(line.unitPriceCents),
                  discount: fromCents(lineTotals.discountCents),
                  taxRate: line.taxRate,
                  taxAmount: fromCents(lineTotals.taxCents),
                  subtotal: fromCents(lineTotals.baseCents),
                  total: fromCents(lineTotals.netCents),
                };
              }),
            },
          },
        });

        for (const line of lineInputs) {
          const where = {
            productId: line.product.id,
            warehouseId: warehouse.id,
          };
          const stock = await tx.stock.findUnique({
            where: { productId_warehouseId: where },
          });
          if (!stock || stock.quantity < line.quantity) {
            throw new BadRequestException(
              `Stock insuficiente para ${line.product.name}`,
            );
          }

          const updated = await tx.stock.updateMany({
            where: { ...where, quantity: { gte: line.quantity } },
            data: { quantity: { decrement: line.quantity } },
          });
          if (updated.count === 0) {
            throw new BadRequestException(`Stock insuficiente para ${line.product.name}`);
          }

          const after = await tx.stock.findUniqueOrThrow({
            where: { productId_warehouseId: where },
          });
          await tx.inventoryMovement.create({
            data: {
              type: 'SALE',
              productId: line.product.id,
              warehouseId: warehouse.id,
              quantity: line.quantity,
              previousStock: after.quantity + line.quantity,
              newStock: after.quantity,
              reference: number,
              userId,
            },
          });
        }

        if (cashSession) {
          await tx.cashMovement.create({
            data: {
              cashSessionId: cashSession.id,
              type: 'SALE',
              amount: fromCents(totals.totalCents),
              description: `Venta ${number}`,
              saleId: created.id,
              userId,
            },
          });
        }

        return tx.sale.findUniqueOrThrow({ where: { id: created.id }, include: saleInclude });
      });

      await this.audit.log({
        userId,
        action: 'SALE_CREATED',
        entity: 'Sale',
        entityId: sale.id,
        meta: { number: sale.number, total: Number(sale.total) },
      });

      let result = sale;
      try {
        await this.sri.queueForSale(sale.id, userId);
        result = await this.prisma.sale.findUniqueOrThrow({
          where: { id: sale.id },
          include: saleInclude,
        });
      } catch {
        // La venta no debe fallar si el comprobante SRI no se puede generar
        // (por ejemplo, si aún no se configuró el RUC del emisor).
      }

      return toSaleDto(result);
    } catch (error) {
      // Reintento concurrente con la misma Idempotency-Key: devolvemos la venta ya creada.
      if (
        idempotencyKey &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.sale.findUnique({
          where: { idempotencyKey },
          include: saleInclude,
        });
        if (existing) return toSaleDto(existing);
      }
      throw error;
    }
  }

  async findAll(query: QuerySalesDto) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to
      ? new Date(query.to.length === 10 ? `${query.to}T23:59:59.999` : query.to)
      : undefined;

    const where: Prisma.SaleWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(from || to
        ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
        : {}),
      ...(query.search
        ? {
            OR: [
              { number: { contains: query.search, mode: 'insensitive' } },
              { customer: { name: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [total, sales] = await this.prisma.$transaction([
      this.prisma.sale.count({ where }),
      this.prisma.sale.findMany({
        where,
        include: saleInclude,
        orderBy: { createdAt: 'desc' },
        ...paginationArgs(query.page, query.pageSize),
      }),
    ]);

    return {
      data: sales.map(toSaleDto),
      meta: paginationMeta(total, query.page, query.pageSize),
    };
  }

  async findOne(id: string) {
    const sale = await this.prisma.sale.findUnique({ where: { id }, include: saleInclude });
    if (!sale) throw new NotFoundException('Venta no encontrada');
    return toSaleDto(sale);
  }

  async void(id: string, adminId: string) {
    const sale = await this.prisma.sale.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!sale) throw new NotFoundException('Venta no encontrada');
    if (sale.status === 'VOIDED') throw new BadRequestException('La venta ya está anulada');

    await this.prisma.$transaction(async (tx) => {
      for (const item of sale.items) {
        if (!item.productId) continue;
        const stock = await tx.stock.upsert({
          where: {
            productId_warehouseId: {
              productId: item.productId,
              warehouseId: sale.warehouseId,
            },
          },
          update: { quantity: { increment: item.quantity } },
          create: {
            productId: item.productId,
            warehouseId: sale.warehouseId,
            quantity: item.quantity,
          },
        });
        await tx.inventoryMovement.create({
          data: {
            type: 'RETURN',
            productId: item.productId,
            warehouseId: sale.warehouseId,
            quantity: item.quantity,
            previousStock: stock.quantity - item.quantity,
            newStock: stock.quantity,
            reference: sale.number,
            note: 'Anulación de venta',
            userId: adminId,
          },
        });
      }

      await tx.sale.update({
        where: { id },
        data: { status: 'VOIDED', voidedAt: new Date(), voidedById: adminId },
      });

      if (sale.paymentMethod === 'CASH') {
        // El reverso se registra en la caja abierta del administrador, si existe.
        const openSession = await tx.cashSession.findFirst({
          where: { userId: adminId, status: 'OPEN' },
          orderBy: { openedAt: 'desc' },
        });
        if (openSession) {
          await tx.cashMovement.create({
            data: {
              cashSessionId: openSession.id,
              type: 'SALE_VOID',
              amount: sale.total,
              description: `Anulación venta ${sale.number}`,
              saleId: sale.id,
              userId: adminId,
            },
          });
        }
      }
    });

    await this.audit.log({
      userId: adminId,
      action: 'SALE_VOIDED',
      entity: 'Sale',
      entityId: id,
      meta: { number: sale.number },
    });

    return this.findOne(id);
  }
}

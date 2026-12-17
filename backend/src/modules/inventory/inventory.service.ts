import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { MovementType } from '@veltro/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.module';
import { paginationArgs, paginationMeta } from '../../common/dto/pagination.dto';
import type {
  CreateMovementDto,
  CreateWarehouseDto,
  QueryMovementsDto,
  QueryStockDto,
  UpdateWarehouseDto,
} from './dto';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ─── Bodegas ──────────────────────────────────────────────

  listWarehouses() {
    return this.prisma.warehouse.findMany({ orderBy: [{ isDefault: 'desc' }, { name: 'asc' }] });
  }

  async createWarehouse(dto: CreateWarehouseDto) {
    const count = await this.prisma.warehouse.count();
    const isDefault = dto.isDefault ?? count === 0;

    return this.prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.warehouse.updateMany({ data: { isDefault: false } });
      }
      return tx.warehouse.create({
        data: {
          name: dto.name.trim(),
          code: dto.code.trim().toUpperCase(),
          isDefault,
          active: dto.active ?? true,
        },
      });
    });
  }

  async updateWarehouse(id: string, dto: UpdateWarehouseDto) {
    const warehouse = await this.prisma.warehouse.findUnique({ where: { id } });
    if (!warehouse) throw new NotFoundException('Bodega no encontrada');

    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.warehouse.updateMany({ where: { id: { not: id } }, data: { isDefault: false } });
      }
      return tx.warehouse.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          code: dto.code?.trim().toUpperCase(),
          isDefault: dto.isDefault,
          active: dto.active,
        },
      });
    });
  }

  /** Bodega por defecto (o la primera activa) para ventas. */
  async resolveDefaultWarehouse(warehouseId?: string) {
    if (warehouseId) {
      const warehouse = await this.prisma.warehouse.findUnique({ where: { id: warehouseId } });
      if (!warehouse || !warehouse.active) throw new BadRequestException('Bodega inválida');
      return warehouse;
    }
    const warehouse =
      (await this.prisma.warehouse.findFirst({ where: { isDefault: true, active: true } })) ??
      (await this.prisma.warehouse.findFirst({ where: { active: true }, orderBy: { createdAt: 'asc' } }));
    if (!warehouse) {
      throw new BadRequestException('No existe una bodega activa. Cree una bodega primero.');
    }
    return warehouse;
  }

  // ─── Existencias ─────────────────────────────────────────

  async listStock(query: QueryStockDto) {
    const where: Prisma.StockWhereInput = {
      ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
      product: {
        active: true,
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' } },
                { sku: { contains: query.search, mode: 'insensitive' } },
                { barcode: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.stock.count({ where }),
      this.prisma.stock.findMany({
        where,
        include: {
          product: {
            select: {
              id: true,
              name: true,
              sku: true,
              barcode: true,
              minStock: true,
              salePrice: true,
              category: { select: { name: true } },
            },
          },
          warehouse: { select: { id: true, name: true, code: true } },
        },
        orderBy: { product: { name: 'asc' } },
        ...paginationArgs(query.page, query.pageSize),
      }),
    ]);

    return {
      data: rows.map((row) => ({
        ...row,
        product: { ...row.product, salePrice: Number(row.product.salePrice) },
        lowStock: row.quantity <= row.product.minStock,
      })),
      meta: paginationMeta(total, query.page, query.pageSize),
    };
  }

  async lowStock() {
    const products = await this.prisma.product.findMany({
      where: { active: true },
      select: {
        id: true,
        name: true,
        sku: true,
        minStock: true,
        stocks: { select: { quantity: true } },
      },
    });

    return products
      .map((p) => {
        const stock = p.stocks.reduce((sum, s) => sum + s.quantity, 0);
        return { id: p.id, name: p.name, sku: p.sku, stock, minStock: p.minStock, deficit: p.minStock - stock };
      })
      .filter((p) => p.stock <= p.minStock)
      .sort((a, b) => b.deficit - a.deficit)
      .slice(0, 200);
  }

  // ─── Movimientos / kardex ───────────────────────────────

  async listMovements(query: QueryMovementsDto) {
    const where: Prisma.InventoryMovementWhereInput = {
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.inventoryMovement.count({ where }),
      this.prisma.inventoryMovement.findMany({
        where,
        include: {
          product: { select: { id: true, name: true, sku: true } },
          warehouse: { select: { id: true, name: true } },
          user: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        ...paginationArgs(query.page, query.pageSize),
      }),
    ]);

    return {
      data: rows,
      meta: paginationMeta(total, query.page, query.pageSize),
    };
  }

  async createMovement(dto: CreateMovementDto, userId: string) {
    if (dto.type !== MovementType.ADJUSTMENT && dto.quantity <= 0) {
      throw new BadRequestException('La cantidad debe ser mayor que cero');
    }

    const [product, warehouse] = await Promise.all([
      this.prisma.product.findUnique({ where: { id: dto.productId } }),
      this.prisma.warehouse.findUnique({ where: { id: dto.warehouseId } }),
    ]);
    if (!product || !product.active) throw new BadRequestException('Producto inválido o inactivo');
    if (!warehouse || !warehouse.active) throw new BadRequestException('Bodega inválida o inactiva');

    const movement = await this.prisma.$transaction(async (tx) => {
      const stock = await tx.stock.findUnique({
        where: { productId_warehouseId: { productId: dto.productId, warehouseId: dto.warehouseId } },
      });
      const previousStock = stock?.quantity ?? 0;

      const newStock =
        dto.type === MovementType.ENTRY
          ? previousStock + dto.quantity
          : dto.type === MovementType.EXIT
            ? previousStock - dto.quantity
            : dto.quantity;

      if (newStock < 0) {
        throw new BadRequestException(
          `Stock insuficiente: existen ${previousStock} unidades de ${product.name}`,
        );
      }
      if (newStock === previousStock) {
        throw new BadRequestException('La existencia no cambia con este ajuste');
      }

      await tx.stock.upsert({
        where: { productId_warehouseId: { productId: dto.productId, warehouseId: dto.warehouseId } },
        update: { quantity: newStock },
        create: { productId: dto.productId, warehouseId: dto.warehouseId, quantity: newStock },
      });

      return tx.inventoryMovement.create({
        data: {
          type: dto.type,
          productId: dto.productId,
          warehouseId: dto.warehouseId,
          quantity: dto.type === MovementType.ADJUSTMENT ? Math.abs(newStock - previousStock) : dto.quantity,
          previousStock,
          newStock,
          note: dto.note?.trim(),
          userId,
        },
        include: { product: { select: { name: true } }, warehouse: { select: { name: true } } },
      });
    });

    await this.audit.log({
      userId,
      action: `INVENTORY_${dto.type}`,
      entity: 'InventoryMovement',
      entityId: movement.id,
      meta: { productId: dto.productId, warehouseId: dto.warehouseId, quantity: dto.quantity },
    });
    return movement;
  }
}

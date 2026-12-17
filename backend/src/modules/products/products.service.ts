import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { DEFAULT_TAX_RATE } from '@veltro/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.module';
import { paginationArgs, paginationMeta } from '../../common/dto/pagination.dto';
import type { CreateProductDto, QueryProductsDto, UpdateProductDto } from './dto';

const productInclude = {
  category: { select: { id: true, name: true } },
  stocks: { select: { warehouseId: true, quantity: true } },
} satisfies Prisma.ProductInclude;

type ProductWithRelations = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

function toProductDto(product: ProductWithRelations) {
  return {
    ...product,
    purchasePrice: Number(product.purchasePrice),
    salePrice: Number(product.salePrice),
    taxRate: Number(product.taxRate),
    stock: product.stocks.reduce((sum, s) => sum + s.quantity, 0),
  };
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async ensureCategory(categoryId: string) {
    const category = await this.prisma.category.findUnique({ where: { id: categoryId } });
    if (!category || !category.active) {
      throw new BadRequestException('La categoría no existe o está inactiva');
    }
  }

  async findAll(query: QueryProductsDto) {
    const where: Prisma.ProductWhereInput = {
      ...(query.active !== undefined ? { active: query.active } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { sku: { contains: query.search, mode: 'insensitive' } },
              { barcode: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, products] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        include: productInclude,
        orderBy: { name: 'asc' },
        ...paginationArgs(query.page, query.pageSize),
      }),
    ]);

    return {
      data: products.map(toProductDto),
      meta: paginationMeta(total, query.page, query.pageSize),
    };
  }

  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({ where: { id }, include: productInclude });
    if (!product) throw new NotFoundException('Producto no encontrado');
    return toProductDto(product);
  }

  async findByBarcode(barcode: string) {
    const product = await this.prisma.product.findFirst({
      where: { barcode, active: true },
      include: productInclude,
    });
    if (!product) throw new NotFoundException('Producto no encontrado para ese código de barras');
    return toProductDto(product);
  }

  async create(dto: CreateProductDto, actorId: string) {
    if (dto.categoryId) await this.ensureCategory(dto.categoryId);

    const product = await this.prisma.product.create({
      data: {
        sku: dto.sku.trim(),
        barcode: dto.barcode?.trim() || null,
        name: dto.name.trim(),
        description: dto.description?.trim(),
        categoryId: dto.categoryId ?? null,
        purchasePrice: dto.purchasePrice,
        salePrice: dto.salePrice,
        taxRate: dto.taxRate ?? DEFAULT_TAX_RATE,
        minStock: dto.minStock ?? 0,
        imageUrl: dto.imageUrl,
        active: dto.active ?? true,
      },
      include: productInclude,
    });

    await this.audit.log({
      userId: actorId,
      action: 'PRODUCT_CREATED',
      entity: 'Product',
      entityId: product.id,
      meta: { sku: product.sku, name: product.name },
    });
    return toProductDto(product);
  }

  async update(id: string, dto: UpdateProductDto, actorId: string) {
    await this.findOne(id);
    if (dto.categoryId) await this.ensureCategory(dto.categoryId);

    const product = await this.prisma.product.update({
      where: { id },
      data: {
        sku: dto.sku?.trim(),
        barcode: dto.barcode === undefined ? undefined : dto.barcode.trim() || null,
        name: dto.name?.trim(),
        description: dto.description?.trim(),
        categoryId: dto.categoryId,
        purchasePrice: dto.purchasePrice,
        salePrice: dto.salePrice,
        taxRate: dto.taxRate,
        minStock: dto.minStock,
        imageUrl: dto.imageUrl,
        active: dto.active,
      },
      include: productInclude,
    });

    await this.audit.log({
      userId: actorId,
      action: 'PRODUCT_UPDATED',
      entity: 'Product',
      entityId: id,
      meta: { fields: Object.keys(dto) },
    });
    return toProductDto(product);
  }

  async remove(id: string, actorId: string) {
    await this.findOne(id);
    // Eliminación lógica: no se puede borrar un producto con ventas o kardex.
    await this.prisma.product.update({ where: { id }, data: { active: false } });
    await this.audit.log({
      userId: actorId,
      action: 'PRODUCT_DEACTIVATED',
      entity: 'Product',
      entityId: id,
    });
    return { message: 'Producto desactivado' };
  }
}

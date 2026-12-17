import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.module';
import type { CreateCategoryDto, QueryCategoriesDto, UpdateCategoryDto } from './dto';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  findAll(query: QueryCategoriesDto) {
    const where: Prisma.CategoryWhereInput = {
      ...(query.active !== undefined ? { active: query.active } : {}),
      ...(query.search
        ? { name: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };
    return this.prisma.category.findMany({
      where,
      orderBy: { name: 'asc' },
      include: { _count: { select: { products: true } } },
    });
  }

  async findOne(id: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });
    if (!category) throw new NotFoundException('Categoría no encontrada');
    return category;
  }

  async create(dto: CreateCategoryDto, actorId: string) {
    const category = await this.prisma.category.create({
      data: { name: dto.name.trim(), description: dto.description?.trim(), active: dto.active ?? true },
    });
    await this.audit.log({
      userId: actorId,
      action: 'CATEGORY_CREATED',
      entity: 'Category',
      entityId: category.id,
    });
    return category;
  }

  async update(id: string, dto: UpdateCategoryDto, actorId: string) {
    await this.findOne(id);
    const category = await this.prisma.category.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        description: dto.description?.trim(),
        active: dto.active,
      },
    });
    await this.audit.log({
      userId: actorId,
      action: 'CATEGORY_UPDATED',
      entity: 'Category',
      entityId: id,
      meta: { fields: Object.keys(dto) },
    });
    return category;
  }

  async remove(id: string, actorId: string) {
    await this.findOne(id);
    // Eliminación lógica: conserva el histórico de productos y ventas.
    await this.prisma.category.update({ where: { id }, data: { active: false } });
    await this.audit.log({
      userId: actorId,
      action: 'CATEGORY_DEACTIVATED',
      entity: 'Category',
      entityId: id,
    });
    return { message: 'Categoría desactivada' };
  }
}

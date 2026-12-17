import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { IdentificationType, isValidCedula, isValidRuc } from '@veltro/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.module';
import { paginationArgs, paginationMeta } from '../../common/dto/pagination.dto';
import type { CreateCustomerDto, QueryCustomersDto, UpdateCustomerDto } from './dto';

export const FINAL_CONSUMER_IDENTIFICATION = '9999999999999';

function normalizeIdentification(
  type: IdentificationType,
  identification?: string,
): string {
  const value = identification?.trim();
  if (!value) {
    if (type === IdentificationType.CONSUMIDOR_FINAL) return FINAL_CONSUMER_IDENTIFICATION;
    throw new BadRequestException('La identificación es obligatoria para este tipo de cliente');
  }
  if (type === IdentificationType.CEDULA && !isValidCedula(value)) {
    throw new BadRequestException('La cédula no es válida (10 dígitos y dígito verificador)');
  }
  if (type === IdentificationType.RUC && !isValidRuc(value)) {
    throw new BadRequestException('El RUC no es válido (13 dígitos y dígito verificador)');
  }
  return value;
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findAll(query: QueryCustomersDto) {
    const where: Prisma.CustomerWhereInput = {
      ...(query.active !== undefined ? { active: query.active } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { identification: { contains: query.search } },
              { email: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, customers] = await this.prisma.$transaction([
      this.prisma.customer.count({ where }),
      this.prisma.customer.findMany({
        where,
        orderBy: { name: 'asc' },
        ...paginationArgs(query.page, query.pageSize),
      }),
    ]);

    return {
      data: customers,
      meta: paginationMeta(total, query.page, query.pageSize),
    };
  }

  async findOne(id: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        sales: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: { id: true, number: true, total: true, status: true, createdAt: true },
        },
      },
    });
    if (!customer) throw new NotFoundException('Cliente no encontrado');
    return {
      ...customer,
      sales: customer.sales.map((s) => ({ ...s, total: Number(s.total) })),
    };
  }

  /** Búsqueda exacta por cédula/RUC en la base local (sin servicios externos). */
  async findByIdentification(identification: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { identification: identification.trim() },
    });
    if (!customer) throw new NotFoundException('Cliente no encontrado');
    return customer;
  }

  async create(dto: CreateCustomerDto, actorId: string) {
    const identificationType = dto.identificationType ?? IdentificationType.CONSUMIDOR_FINAL;
    const identification = normalizeIdentification(identificationType, dto.identification);
    const existing = await this.prisma.customer.findUnique({ where: { identification } });
    if (existing) {
      throw new BadRequestException('Ya existe un cliente con esa identificación');
    }
    const customer = await this.prisma.customer.create({
      data: {
        identificationType,
        identification,
        name: dto.name.trim(),
        email: dto.email?.trim().toLowerCase(),
        phone: dto.phone?.trim(),
        address: dto.address?.trim(),
        active: dto.active ?? true,
      },
    });
    await this.audit.log({
      userId: actorId,
      action: 'CUSTOMER_CREATED',
      entity: 'Customer',
      entityId: customer.id,
    });
    return customer;
  }

  async update(id: string, dto: UpdateCustomerDto, actorId: string) {
    const current = await this.prisma.customer.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Cliente no encontrado');

    const identificationType = dto.identificationType ?? current.identificationType;
    const identificationChanged =
      (dto.identification !== undefined &&
        dto.identification.trim() !== current.identification) ||
      (dto.identificationType !== undefined &&
        dto.identificationType !== current.identificationType);

    const customer = await this.prisma.customer.update({
      where: { id },
      data: {
        identificationType: dto.identificationType,
        identification: identificationChanged
          ? normalizeIdentification(
              identificationType,
              dto.identification ?? current.identification,
            )
          : undefined,
        name: dto.name?.trim(),
        email: dto.email?.trim().toLowerCase(),
        phone: dto.phone?.trim(),
        address: dto.address?.trim(),
        active: dto.active,
      },
    });
    await this.audit.log({
      userId: actorId,
      action: 'CUSTOMER_UPDATED',
      entity: 'Customer',
      entityId: id,
      meta: { fields: Object.keys(dto) },
    });
    return customer;
  }

  async remove(id: string, actorId: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id } });
    if (!customer) throw new NotFoundException('Cliente no encontrado');
    await this.prisma.customer.update({ where: { id }, data: { active: false } });
    await this.audit.log({
      userId: actorId,
      action: 'CUSTOMER_DEACTIVATED',
      entity: 'Customer',
      entityId: id,
    });
    return { message: 'Cliente desactivado' };
  }
}

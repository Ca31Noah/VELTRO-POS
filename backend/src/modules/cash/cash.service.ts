import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CashMovement } from '@prisma/client';
import { fromCents, toCents } from '@veltro/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.module';
import { paginationArgs, paginationMeta } from '../../common/dto/pagination.dto';
import type { CashMovementDto, CloseCashDto, OpenCashDto, QueryCashSessionsDto } from './dto';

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

@Injectable()
export class CashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private summarize(
    movements: Pick<CashMovement, 'type' | 'amount'>[],
    openingAmount: number | string | { toString(): string },
  ): CashSummary {
    const totals = { sales: 0, income: 0, expenses: 0, withdrawals: 0, voids: 0 };
    for (const movement of movements) {
      const cents = toCents(movement.amount.toString());
      switch (movement.type) {
        case 'SALE':
          totals.sales += cents;
          break;
        case 'IN':
          totals.income += cents;
          break;
        case 'OUT':
          totals.withdrawals += cents;
          break;
        case 'EXPENSE':
          totals.expenses += cents;
          break;
        case 'SALE_VOID':
          totals.voids += cents;
          break;
        default:
          break;
      }
    }
    const opening = toCents(openingAmount.toString());
    const expected =
      opening + totals.sales + totals.income - totals.expenses - totals.withdrawals - totals.voids;

    return {
      opening: fromCents(opening),
      sales: fromCents(totals.sales),
      income: fromCents(totals.income),
      expenses: fromCents(totals.expenses),
      withdrawals: fromCents(totals.withdrawals),
      voids: fromCents(totals.voids),
      expected: fromCents(expected),
      movements: movements.length,
    };
  }

  async current(userId: string) {
    const session = await this.prisma.cashSession.findFirst({
      where: { userId, status: 'OPEN' },
      include: { movements: { orderBy: { createdAt: 'desc' } } },
    });
    if (!session) return null;

    const { movements, ...rest } = session;
    return {
      session: {
        ...rest,
        openingAmount: Number(rest.openingAmount),
      },
      movements: movements.map((m) => ({ ...m, amount: Number(m.amount) })),
      summary: this.summarize(movements, session.openingAmount),
    };
  }

  async open(userId: string, dto: OpenCashDto) {
    const existing = await this.prisma.cashSession.findFirst({
      where: { userId, status: 'OPEN' },
    });
    if (existing) throw new BadRequestException('Ya tiene una caja abierta');

    if (dto.warehouseId) {
      const warehouse = await this.prisma.warehouse.findUnique({ where: { id: dto.warehouseId } });
      if (!warehouse || !warehouse.active) throw new BadRequestException('Bodega inválida');
    }

    const session = await this.prisma.$transaction(async (tx) => {
      const created = await tx.cashSession.create({
        data: {
          userId,
          warehouseId: dto.warehouseId ?? null,
          openingAmount: dto.openingAmount,
          notes: dto.notes?.trim(),
          openKey: userId,
        },
      });
      await tx.cashMovement.create({
        data: {
          cashSessionId: created.id,
          type: 'OPENING',
          amount: dto.openingAmount,
          description: 'Apertura de caja',
          userId,
        },
      });
      return created;
    });

    await this.audit.log({
      userId,
      action: 'CASH_OPENED',
      entity: 'CashSession',
      entityId: session.id,
      meta: { openingAmount: dto.openingAmount },
    });
    return this.findOne(session.id);
  }

  async close(userId: string, dto: CloseCashDto) {
    const session = await this.prisma.cashSession.findFirst({
      where: { userId, status: 'OPEN' },
      include: { movements: true },
    });
    if (!session) throw new BadRequestException('No tiene una caja abierta');

    const summary = this.summarize(session.movements, session.openingAmount);
    const expectedCents = toCents(summary.expected);
    const closingCents = toCents(dto.closingAmount);
    const difference = fromCents(closingCents - expectedCents);

    const closed = await this.prisma.cashSession.update({
      where: { id: session.id },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
        closingAmount: dto.closingAmount,
        expectedAmount: summary.expected,
        difference,
        openKey: null,
        notes: dto.notes ? `${session.notes ? `${session.notes} | ` : ''}${dto.notes}` : session.notes,
      },
    });

    await this.audit.log({
      userId,
      action: 'CASH_CLOSED',
      entity: 'CashSession',
      entityId: session.id,
      meta: { expected: summary.expected, counted: dto.closingAmount, difference },
    });

    return {
      session: {
        ...closed,
        openingAmount: Number(closed.openingAmount),
        closingAmount: Number(closed.closingAmount),
        expectedAmount: Number(closed.expectedAmount),
        difference: Number(closed.difference),
      },
      summary,
    };
  }

  async addMovement(userId: string, dto: CashMovementDto) {
    const session = await this.prisma.cashSession.findFirst({
      where: { userId, status: 'OPEN' },
    });
    if (!session) throw new BadRequestException('Debe abrir la caja primero');

    const movement = await this.prisma.cashMovement.create({
      data: {
        cashSessionId: session.id,
        type: dto.type,
        amount: dto.amount,
        description: dto.description.trim(),
        userId,
      },
    });
    await this.audit.log({
      userId,
      action: `CASH_${dto.type}`,
      entity: 'CashMovement',
      entityId: movement.id,
      meta: { amount: dto.amount },
    });
    return { ...movement, amount: Number(movement.amount) };
  }

  async findAll(query: QueryCashSessionsDto) {
    const where = query.status ? { status: query.status } : {};
    const [total, sessions] = await this.prisma.$transaction([
      this.prisma.cashSession.count({ where }),
      this.prisma.cashSession.findMany({
        where,
        include: {
          user: { select: { id: true, name: true } },
          movements: { select: { type: true, amount: true } },
        },
        orderBy: { openedAt: 'desc' },
        ...paginationArgs(query.page, query.pageSize),
      }),
    ]);

    return {
      data: sessions.map(({ movements, ...session }) => ({
        ...session,
        openingAmount: Number(session.openingAmount),
        closingAmount: session.closingAmount === null ? null : Number(session.closingAmount),
        expectedAmount: session.expectedAmount === null ? null : Number(session.expectedAmount),
        difference: session.difference === null ? null : Number(session.difference),
        summary: this.summarize(movements, session.openingAmount),
      })),
      meta: paginationMeta(total, query.page, query.pageSize),
    };
  }

  async findOne(id: string) {
    const session = await this.prisma.cashSession.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true } },
        movements: {
          orderBy: { createdAt: 'desc' },
          include: { sale: { select: { id: true, number: true } } },
        },
      },
    });
    if (!session) throw new NotFoundException('Sesión de caja no encontrada');

    return {
      ...session,
      openingAmount: Number(session.openingAmount),
      closingAmount: session.closingAmount === null ? null : Number(session.closingAmount),
      expectedAmount: session.expectedAmount === null ? null : Number(session.expectedAmount),
      difference: session.difference === null ? null : Number(session.difference),
      movements: session.movements.map((m) => ({ ...m, amount: Number(m.amount) })),
      summary: this.summarize(session.movements, session.openingAmount),
    };
  }
}

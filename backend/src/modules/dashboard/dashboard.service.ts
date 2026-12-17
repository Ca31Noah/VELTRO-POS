import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

function startOfDay(date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfMonth(date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string) {
    const now = new Date();
    const today = startOfDay(now);
    const month = startOfMonth(now);
    const days = 14;
    const chartFrom = new Date(today);
    chartFrom.setDate(chartFrom.getDate() - (days - 1));

    const [todayAgg, monthAgg, productsCount, customersCount, recentSales, chartSales, openCash, stockProducts] =
      await Promise.all([
        this.prisma.sale.aggregate({
          where: { status: 'COMPLETED', createdAt: { gte: today } },
          _sum: { total: true },
          _count: { _all: true },
        }),
        this.prisma.sale.aggregate({
          where: { status: 'COMPLETED', createdAt: { gte: month } },
          _sum: { total: true },
          _count: { _all: true },
        }),
        this.prisma.product.count({ where: { active: true } }),
        this.prisma.customer.count({ where: { active: true } }),
        this.prisma.sale.findMany({
          where: { status: 'COMPLETED' },
          orderBy: { createdAt: 'desc' },
          take: 6,
          include: {
            customer: { select: { name: true } },
            user: { select: { name: true } },
          },
        }),
        this.prisma.sale.findMany({
          where: { status: 'COMPLETED', createdAt: { gte: chartFrom } },
          select: { createdAt: true, total: true },
        }),
        this.prisma.cashSession.findFirst({
          where: { userId, status: 'OPEN' },
          select: { id: true, openedAt: true, openingAmount: true },
        }),
        this.prisma.product.findMany({
          where: { active: true },
          select: { minStock: true, stocks: { select: { quantity: true } } },
        }),
      ]);

    const byDay = new Map<string, { total: number; count: number }>();
    for (const sale of chartSales) {
      const key = dayKey(sale.createdAt);
      const entry = byDay.get(key) ?? { total: 0, count: 0 };
      entry.total += Number(sale.total);
      entry.count += 1;
      byDay.set(key, entry);
    }

    const chart: { date: string; total: number; count: number }[] = [];
    for (let i = 0; i < days; i += 1) {
      const date = new Date(chartFrom);
      date.setDate(chartFrom.getDate() + i);
      const key = dayKey(date);
      const entry = byDay.get(key) ?? { total: 0, count: 0 };
      chart.push({ date: key, total: Math.round(entry.total * 100) / 100, count: entry.count });
    }

    const lowStockCount = stockProducts.filter(
      (p) => p.stocks.reduce((sum, s) => sum + s.quantity, 0) <= p.minStock,
    ).length;

    return {
      salesToday: {
        count: todayAgg._count._all,
        total: Number(todayAgg._sum.total ?? 0),
      },
      salesMonth: {
        count: monthAgg._count._all,
        total: Number(monthAgg._sum.total ?? 0),
      },
      productsCount,
      customersCount,
      lowStockCount,
      cash: openCash
        ? {
            open: true,
            sessionId: openCash.id,
            openedAt: openCash.openedAt,
            openingAmount: Number(openCash.openingAmount),
          }
        : { open: false },
      chart,
      recentSales: recentSales.map((sale) => ({
        id: sale.id,
        number: sale.number,
        total: Number(sale.total),
        paymentMethod: sale.paymentMethod,
        createdAt: sale.createdAt,
        customer: sale.customer?.name ?? 'Consumidor final',
        seller: sale.user.name,
      })),
    };
  }
}

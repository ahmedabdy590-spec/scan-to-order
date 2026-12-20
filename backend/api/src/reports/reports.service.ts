import { Injectable } from '@nestjs/common';
import { OrderStatus, PayStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { nairobiDayRange } from '../common/time';

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  /** One day's numbers for the staff dashboard (Nairobi time). */
  async daily(date?: string) {
    const { from, to, date: day } = nairobiDayRange(date);
    const [payments, orders, top] = await Promise.all([
      this.prisma.payment.groupBy({
        by: ['method'],
        where: { status: PayStatus.PAID, createdAt: { gte: from, lt: to } },
        _sum: { amountKes: true },
        _count: true,
      }),
      this.prisma.order.findMany({
        where: { createdAt: { gte: from, lt: to }, status: { not: OrderStatus.CANCELLED } },
        select: { status: true, createdAt: true, servedAt: true },
      }),
      this.prisma.orderItem.groupBy({
        by: ['name'],
        where: { order: { createdAt: { gte: from, lt: to }, status: { not: OrderStatus.CANCELLED } } },
        _sum: { quantity: true },
        orderBy: { _sum: { quantity: 'desc' } },
        take: 5,
      }),
    ]);
    const salesKes = payments.reduce((s, p) => s + (p._sum.amountKes || 0), 0);
    const byMethod = Object.fromEntries(payments.map((p) => [p.method, p._sum.amountKes || 0]));
    const served = orders.filter((o) => o.servedAt);
    const avgServeMinutes = served.length
      ? Math.round(served.reduce((s, o) => s + (o.servedAt!.getTime() - o.createdAt.getTime()), 0) / served.length / 60_000)
      : null;
    return {
      date: day,
      salesKes,
      byMethod,
      mpesaShare: salesKes ? Math.round(((byMethod.MPESA || 0) / salesKes) * 100) : null,
      orders: orders.length,
      openOrders: orders.filter((o) => o.status !== OrderStatus.PAID).length,
      unpaidServed: orders.filter((o) => o.status === OrderStatus.SERVED).length,
      avgServeMinutes,
      topItems: top.map((t) => ({ name: t.name, quantity: t._sum.quantity || 0 })),
    };
  }
}

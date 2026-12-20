import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { LocationType, OrderStatus, OrderType, PayStatus, Prisma, Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { StaffUser } from '../auth/staff-user';
import { normalizeKenyanPhone } from '../common/phone';
import { nairobiDayRange } from '../common/time';
import { AddItemsDto, CreateOrderDto, ListOrdersQuery, OrderLineDto } from './orders.dto';

export const ORDER_INCLUDE = {
  items: { orderBy: [{ round: 'asc' }, { createdAt: 'asc' }] },
  location: { select: { id: true, type: true, label: true } },
  booking: { select: { reference: true, guestName: true, roomLabel: true } },
  handledBy: { select: { id: true, name: true } },
  payments: {
    orderBy: { createdAt: 'asc' },
    select: { id: true, method: true, status: true, amountKes: true, mpesaReceipt: true, resultDesc: true, createdAt: true },
  },
} satisfies Prisma.OrderInclude;

type OrderWithAll = Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

/** Open = still needs the kitchen, the waiter or a payment. */
const OPEN: OrderStatus[] = [OrderStatus.PLACED, OrderStatus.ACCEPTED, OrderStatus.PREPARING, OrderStatus.READY, OrderStatus.SERVED];
const FLOW: OrderStatus[] = [OrderStatus.PLACED, OrderStatus.ACCEPTED, OrderStatus.PREPARING, OrderStatus.READY, OrderStatus.SERVED];

/** Which statuses each role may set. ADMIN and MANAGER may set any except PAID (only payments set PAID). */
const ROLE_CAN_SET: Partial<Record<Role, OrderStatus[]>> = {
  [Role.KITCHEN]: [OrderStatus.ACCEPTED, OrderStatus.PREPARING, OrderStatus.READY],
  [Role.WAITER]: [OrderStatus.ACCEPTED, OrderStatus.READY, OrderStatus.SERVED, OrderStatus.CANCELLED],
  [Role.CASHIER]: [OrderStatus.CANCELLED],
};

/** Pre-arrival orders show in the kitchen's "scheduled" lane until this many minutes before delivery. */
const SCHEDULE_LEAD_MIN = 45;

@Injectable()
export class OrdersService {
  constructor(private prisma: PrismaService, private rt: RealtimeGateway) {}

  /** Adds the numbers every screen needs: amount paid, balance and whether the bill can be paid now. */
  view(o: OrderWithAll) {
    const paidKes = o.payments.filter((p) => p.status === PayStatus.PAID).reduce((s, p) => s + p.amountKes, 0);
    const balanceKes = Math.max(0, o.totalKes - paidKes);
    const pendingPayment = o.payments.some((p) => p.status === PayStatus.PENDING);
    const scheduledLater =
      !!o.scheduledAt && o.status === OrderStatus.PLACED && o.scheduledAt.getTime() - Date.now() > SCHEDULE_LEAD_MIN * 60_000;
    return {
      ...o,
      paidKes,
      balanceKes,
      pendingPayment,
      // Pay after serving: the bill opens only once the waiter marks the order SERVED
      canPay: o.status === OrderStatus.SERVED && balanceKes > 0 && !pendingPayment,
      scheduledLater,
    };
  }

  async get(id: string) {
    const o = await this.prisma.order.findUnique({ where: { id }, include: ORDER_INCLUDE });
    if (!o) throw new NotFoundException('Order not found');
    return this.view(o);
  }

  /** Re-reads the order and tells every screen about it. */
  async broadcast(id: string, created = false) {
    const o = await this.get(id);
    if (created) this.rt.orderCreated(o);
    else this.rt.orderUpdated(o);
    return o;
  }

  async create(dto: CreateOrderDto) {
    let type: OrderType;
    let locationId: string | null = null;
    let bookingId: string | null = null;
    let scheduledAt: Date | null = null;
    let guestName = dto.guestName?.trim() || null;
    let guestPhone = dto.guestPhone ? normalizeKenyanPhone(dto.guestPhone) : null;

    if (dto.qrToken) {
      const loc = await this.prisma.location.findUnique({ where: { qrToken: dto.qrToken } });
      if (!loc || !loc.active) throw new NotFoundException('This QR code is not active. Please ask a member of staff.');
      type = loc.type === LocationType.TABLE ? OrderType.DINE_IN : OrderType.ROOM_SERVICE;
      locationId = loc.id;
    } else if (dto.bookingReference) {
      const booking = await this.findBooking(dto.bookingReference, dto.bookingPhone);
      if (!dto.scheduledAt) throw new BadRequestException('Choose a delivery time');
      scheduledAt = new Date(dto.scheduledAt);
      if (scheduledAt.getTime() < Date.now() + 30 * 60_000) {
        throw new BadRequestException('Choose a delivery time at least 30 minutes from now');
      }
      if (scheduledAt.getTime() < booking.arrivalDate.getTime()) {
        throw new BadRequestException('Choose a time on or after your arrival day');
      }
      type = OrderType.PRE_ARRIVAL;
      bookingId = booking.id;
      if (booking.roomLabel) {
        const room = await this.prisma.location.findUnique({ where: { label: booking.roomLabel } });
        locationId = room?.id ?? null;
      }
      guestName = guestName || booking.guestName;
      guestPhone = guestPhone || booking.phone;
    } else {
      throw new BadRequestException('Scan the QR code on your table or room, or use your booking reference');
    }

    const lines = await this.priceLines(dto.items, 1);
    const totalKes = lines.reduce((s, l) => s + l.unitKes * l.quantity, 0);

    const order = await this.prisma.order.create({
      data: {
        type,
        status: OrderStatus.PLACED,
        guestName,
        guestPhone,
        notes: dto.notes?.trim() || null,
        totalKes,
        scheduledAt,
        locationId,
        bookingId,
        items: { create: lines },
      },
    });
    return this.broadcast(order.id, true);
  }

  /** Guest adds more dishes to the same bill. Allowed until the bill is paid. */
  async addItems(id: string, dto: AddItemsDto) {
    const o = await this.get(id);
    if (o.status === OrderStatus.PAID || o.status === OrderStatus.CANCELLED) {
      throw new ConflictException('This order is closed. Please start a new order.');
    }
    if (o.pendingPayment) throw new ConflictException('A payment is in progress. Please wait for it to finish.');
    const round = o.round + 1;
    const lines = await this.priceLines(dto.items, round);
    const extra = lines.reduce((s, l) => s + l.unitKes * l.quantity, 0);
    // Food already ready or served: the new dishes send the order back to the kitchen
    const backToKitchen = o.status === OrderStatus.READY || o.status === OrderStatus.SERVED;
    await this.prisma.order.update({
      where: { id },
      data: {
        round,
        totalKes: { increment: extra },
        items: { create: lines },
        ...(backToKitchen ? { status: OrderStatus.PLACED, servedAt: null } : {}),
      },
    });
    return this.broadcast(id);
  }

  /** Guest may cancel only before the kitchen accepts. */
  async guestCancel(id: string) {
    const o = await this.get(id);
    if (o.status !== OrderStatus.PLACED || o.round > 1) {
      throw new ConflictException('The kitchen has started on this order. Please ask a member of staff.');
    }
    await this.prisma.order.update({ where: { id }, data: { status: OrderStatus.CANCELLED } });
    return this.broadcast(id);
  }

  async setStatus(id: string, status: OrderStatus, user: StaffUser) {
    const o = await this.get(id);
    if (status === OrderStatus.PAID) throw new BadRequestException('Orders become PAID when a payment is recorded');
    if (o.status === OrderStatus.PAID || o.status === OrderStatus.CANCELLED) {
      throw new ConflictException(`Order #${o.number} is already ${o.status.toLowerCase()}`);
    }
    const isBoss = user.role === Role.ADMIN || user.role === Role.MANAGER;
    if (!isBoss) {
      if (!(ROLE_CAN_SET[user.role] || []).includes(status)) throw new ForbiddenException('Your role cannot set this status');
      // Others only move orders forward (managers can correct mistakes)
      if (status !== OrderStatus.CANCELLED && FLOW.indexOf(status) <= FLOW.indexOf(o.status)) {
        throw new ConflictException(`Order #${o.number} is already ${o.status.toLowerCase()}`);
      }
    }
    if (status === OrderStatus.CANCELLED && o.paidKes > 0) {
      throw new ConflictException('This order has payments. Refund them before cancelling.');
    }
    await this.prisma.order.update({
      where: { id },
      data: {
        status,
        ...(status === OrderStatus.SERVED ? { servedAt: new Date(), handledById: user.sub } : {}),
        ...(FLOW.indexOf(status) >= 0 && FLOW.indexOf(status) < FLOW.indexOf(OrderStatus.SERVED) ? { servedAt: null } : {}),
      },
    });
    return this.broadcast(id);
  }

  async list(q: ListOrdersQuery) {
    const statuses = q.status
      ? (q.status.split(',').map((s) => s.trim().toUpperCase()).filter((s) => s in OrderStatus) as OrderStatus[])
      : OPEN;
    const where: Prisma.OrderWhereInput = { status: { in: statuses } };
    if (q.locationId) where.locationId = q.locationId;
    if (q.date) {
      const { from, to } = nairobiDayRange(q.date);
      where.createdAt = { gte: from, lt: to };
    }
    const rows = await this.prisma.order.findMany({ where, include: ORDER_INCLUDE, orderBy: { createdAt: 'asc' }, take: 500 });
    return rows.map((o) => this.view(o));
  }

  /** Marks the order PAID when payments cover the total. Called by the payments module. */
  async settleIfPaid(id: string) {
    const o = await this.get(id);
    if (o.status !== OrderStatus.PAID && o.balanceKes === 0 && o.totalKes > 0) {
      await this.prisma.order.update({ where: { id }, data: { status: OrderStatus.PAID, paidAt: new Date() } });
    }
    return this.broadcast(id);
  }

  async findBooking(reference: string, phone?: string) {
    const booking = await this.prisma.booking.findUnique({ where: { reference: reference.trim().toUpperCase() } });
    if (!booking || !phone || booking.phone !== normalizeKenyanPhone(phone)) {
      throw new NotFoundException('We could not find a booking with that reference and phone number');
    }
    return booking;
  }

  /** Looks up current prices on the server. Guests never send prices. */
  private async priceLines(items: OrderLineDto[], round: number) {
    const ids = [...new Set(items.map((i) => i.menuItemId))];
    const menu = await this.prisma.menuItem.findMany({ where: { id: { in: ids } } });
    const byId = new Map(menu.map((m) => [m.id, m]));
    return items.map((i) => {
      const m = byId.get(i.menuItemId);
      if (!m) throw new BadRequestException('A dish in your cart no longer exists. Please refresh the menu.');
      if (!m.available) throw new ConflictException(`${m.name} is sold out right now`);
      return { menuItemId: m.id, name: m.name, unitKes: m.priceKes, quantity: i.quantity, note: i.note?.trim() || null, round };
    });
  }
}

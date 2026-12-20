import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { OrderStatus, PayMethod, PayStatus, Prisma } from '../generated/prisma/client';
import { timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { OrdersService } from '../orders/orders.service';
import { StaffUser } from '../auth/staff-user';
import { normalizeKenyanPhone } from '../common/phone';
import { nairobiDayRange } from '../common/time';
import { DarajaClient } from './mpesa/daraja.client';
import { ManualPaymentDto, StkPushDto } from './payments.dto';

/** Shape of the body Safaricom posts to the callback URL. */
interface StkCallbackBody {
  Body?: {
    stkCallback?: {
      MerchantRequestID: string;
      CheckoutRequestID: string;
      ResultCode: number;
      ResultDesc: string;
      CallbackMetadata?: { Item: { Name: string; Value?: string | number }[] };
    };
  };
}

const PUBLIC_PAYMENT = {
  id: true, orderId: true, method: true, status: true, amountKes: true, mpesaReceipt: true, resultDesc: true, createdAt: true,
} as const;

@Injectable()
export class PaymentsService {
  private log = new Logger('Payments');

  constructor(
    private prisma: PrismaService,
    private rt: RealtimeGateway,
    private orders: OrdersService,
    private daraja: DarajaClient,
  ) {}

  private get mode() {
    return (process.env.MPESA_ENV || 'mock').toLowerCase();
  }

  /** Guest taps "Pay your bill": sends the M-Pesa PIN prompt to their phone. */
  async stkPush(dto: StkPushDto) {
    const phone = normalizeKenyanPhone(dto.phone);
    const order = await this.orders.get(dto.orderId);
    this.assertBillOpen(order);

    // One pending M-Pesa request per order at a time
    const payment = await this.prisma.$transaction(
      async (tx) => {
        const pending = await tx.payment.count({ where: { orderId: order.id, status: PayStatus.PENDING } });
        if (pending) throw new ConflictException('A payment request is already waiting on a phone. Please check your phone.');
        return tx.payment.create({
          data: { orderId: order.id, method: PayMethod.MPESA, status: PayStatus.PENDING, amountKes: order.balanceKes, phone },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    let message = 'Check your phone and enter your M-Pesa PIN';
    if (this.mode === 'mock') {
      const checkoutRequestId = `mock_${payment.id}`;
      await this.prisma.payment.update({ where: { id: payment.id }, data: { checkoutRequestId } });
      this.simulateCallback(checkoutRequestId, payment.amountKes, phone);
      message = 'Test mode: payment will be confirmed in 3 seconds';
    } else {
      try {
        const res = await this.daraja.stkPush({
          phone,
          amount: payment.amountKes,
          accountRef: `RZN${order.number}`,
          description: `Order ${order.number}`,
        });
        await this.prisma.payment.update({ where: { id: payment.id }, data: { checkoutRequestId: res.CheckoutRequestID } });
        message = res.CustomerMessage || message;
      } catch (e) {
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: { status: PayStatus.FAILED, resultDesc: (e as Error).message },
        });
        await this.notify(payment.id);
        throw e;
      }
    }
    await this.notify(payment.id);
    return { paymentId: payment.id, status: PayStatus.PENDING, message };
  }

  /** Safaricom calls this after the guest enters (or cancels) the PIN. */
  async handleCallback(body: StkCallbackBody, key?: string) {
    if (!this.validKey(key)) {
      this.log.warn('Callback with wrong key ignored');
      throw new ForbiddenException();
    }
    const cb = body?.Body?.stkCallback;
    if (!cb?.CheckoutRequestID) return;
    const payment = await this.prisma.payment.findUnique({ where: { checkoutRequestId: cb.CheckoutRequestID } });
    if (!payment) {
      this.log.warn(`Callback for unknown request ${cb.CheckoutRequestID}`);
      return;
    }
    if (payment.status !== PayStatus.PENDING) return; // already handled (Safaricom may retry)

    const meta = Object.fromEntries((cb.CallbackMetadata?.Item || []).map((i) => [i.Name, i.Value]));
    const raw = body as unknown as Prisma.InputJsonValue;

    if (Number(cb.ResultCode) === 0) {
      const amount = Number(meta.Amount);
      if (!(amount >= payment.amountKes)) {
        this.log.error(`Amount mismatch on payment ${payment.id}: expected ${payment.amountKes}, got ${amount}`);
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: { status: PayStatus.FAILED, resultDesc: `Amount mismatch (${amount})`, rawCallback: raw },
        });
      } else {
        try {
          await this.prisma.payment.update({
            where: { id: payment.id },
            data: { status: PayStatus.PAID, mpesaReceipt: String(meta.MpesaReceiptNumber || '') || null, resultDesc: cb.ResultDesc, rawCallback: raw },
          });
        } catch (e) {
          if ((e as Prisma.PrismaClientKnownRequestError).code === 'P2002') {
            this.log.warn(`Receipt ${meta.MpesaReceiptNumber} already recorded`);
            return;
          }
          throw e;
        }
      }
    } else {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: PayStatus.FAILED, resultDesc: cb.ResultDesc, rawCallback: raw },
      });
    }
    await this.notify(payment.id);
    await this.orders.settleIfPaid(payment.orderId);
  }

  /**
   * Guest phone checks a payment. If Safaricom's callback is late, ask Daraja directly.
   */
  async status(id: string) {
    let p = await this.prisma.payment.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Payment not found');
    const ageMs = Date.now() - p.createdAt.getTime();
    if (p.status === PayStatus.PENDING && p.method === PayMethod.MPESA && this.mode !== 'mock' && p.checkoutRequestId && ageMs > 45_000) {
      const q = await this.daraja.stkQuery(p.checkoutRequestId).catch(() => null);
      if (q && q.ResultCode !== undefined) {
        const ok = Number(q.ResultCode) === 0;
        p = await this.prisma.payment.update({
          where: { id },
          data: { status: ok ? PayStatus.PAID : PayStatus.FAILED, resultDesc: q.ResultDesc || null },
        });
        await this.notify(id);
        await this.orders.settleIfPaid(p.orderId);
      } else if (ageMs > 3 * 60_000) {
        p = await this.prisma.payment.update({
          where: { id },
          data: { status: PayStatus.FAILED, resultDesc: 'No answer from M-Pesa. Please try again.' },
        });
        await this.notify(id);
      }
    }
    return this.prisma.payment.findUniqueOrThrow({ where: { id }, select: PUBLIC_PAYMENT });
  }

  /** Waiter or cashier records cash, card or a charge to the guest's room. */
  async manual(dto: ManualPaymentDto, user: StaffUser) {
    const order = await this.orders.get(dto.orderId);
    this.assertBillOpen(order);
    const amountKes = dto.amountKes ?? order.balanceKes;
    if (amountKes > order.balanceKes) throw new ConflictException(`The balance is only KES ${order.balanceKes}`);
    if (dto.method === PayMethod.ROOM_CHARGE && !order.location && !order.booking) {
      throw new ConflictException('Room charge needs a room or a booking on the order');
    }
    const p = await this.prisma.payment.create({
      data: { orderId: order.id, method: dto.method, status: PayStatus.PAID, amountKes, recordedById: user.sub },
    });
    await this.notify(p.id);
    return this.orders.settleIfPaid(order.id);
  }

  list(date?: string) {
    const { from, to } = nairobiDayRange(date);
    return this.prisma.payment.findMany({
      where: { createdAt: { gte: from, lt: to } },
      orderBy: { createdAt: 'desc' },
      include: { order: { select: { number: true, location: { select: { label: true } } } }, recordedBy: { select: { name: true } } },
    });
  }

  /** Pay after serving: the bill opens only when the waiter marks the order SERVED. */
  private assertBillOpen(order: Awaited<ReturnType<OrdersService['get']>>) {
    if (order.status === OrderStatus.PAID) throw new ConflictException('This bill is already paid. Thank you!');
    if (order.status === OrderStatus.CANCELLED) throw new ConflictException('This order was cancelled');
    if (order.status !== OrderStatus.SERVED) {
      throw new ConflictException('You can pay once your order has been served');
    }
    if (order.pendingPayment) throw new ConflictException('A payment request is already waiting on a phone');
    if (order.balanceKes <= 0) throw new ConflictException('Nothing left to pay');
  }

  private async notify(paymentId: string) {
    const p = await this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId }, select: PUBLIC_PAYMENT });
    this.rt.paymentUpdated(p);
  }

  private validKey(key?: string) {
    const secret = process.env.MPESA_CALLBACK_SECRET || '';
    if (!secret) return this.mode === 'mock';
    const a = Buffer.from(key || '');
    const b = Buffer.from(secret);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /** Test mode only. Phone numbers ending in 0001 simulate a guest who cancels the prompt. */
  private simulateCallback(checkoutRequestId: string, amount: number, phone: string) {
    const fail = phone.endsWith('0001');
    setTimeout(() => {
      this.handleCallback(
        {
          Body: {
            stkCallback: {
              MerchantRequestID: 'mock',
              CheckoutRequestID: checkoutRequestId,
              ResultCode: fail ? 1032 : 0,
              ResultDesc: fail ? 'Request cancelled by user' : 'The service request is processed successfully.',
              CallbackMetadata: fail
                ? undefined
                : {
                    Item: [
                      { Name: 'Amount', Value: amount },
                      { Name: 'MpesaReceiptNumber', Value: `MOCK${Date.now().toString(36).toUpperCase()}` },
                      { Name: 'PhoneNumber', Value: Number(phone) },
                    ],
                  },
            },
          },
        },
        process.env.MPESA_CALLBACK_SECRET,
      ).catch((e) => this.log.error(e));
    }, 3000);
  }
}

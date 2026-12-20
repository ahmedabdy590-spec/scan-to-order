import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { normalizeKenyanPhone } from '../common/phone';
import { CreateBookingDto, VerifyBookingDto } from './bookings.dto';

@Injectable()
export class BookingsService {
  constructor(private prisma: PrismaService, private orders: OrdersService) {}

  /** Guest checks their booking before pre-ordering. Shows only what the guest already knows. */
  async verify(dto: VerifyBookingDto) {
    const b = await this.orders.findBooking(dto.reference, dto.phone);
    return { reference: b.reference, guestName: b.guestName, roomLabel: b.roomLabel, arrivalDate: b.arrivalDate };
  }

  list() {
    return this.prisma.booking.findMany({ orderBy: { arrivalDate: 'desc' }, take: 200 });
  }

  async create(dto: CreateBookingDto) {
    const reference = dto.reference.trim().toUpperCase();
    if (await this.prisma.booking.findUnique({ where: { reference } })) throw new ConflictException('Reference already used');
    return this.prisma.booking.create({
      data: {
        reference,
        guestName: dto.guestName.trim(),
        phone: normalizeKenyanPhone(dto.phone),
        roomLabel: dto.roomLabel?.trim() || null,
        arrivalDate: new Date(dto.arrivalDate),
      },
    });
  }
}

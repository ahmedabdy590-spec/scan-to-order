import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Role } from '../generated/prisma/client';
import { Staff } from '../auth/roles.decorator';
import { CreateBookingDto, VerifyBookingDto } from './bookings.dto';
import { BookingsService } from './bookings.service';

@Controller()
export class BookingsController {
  constructor(private bookings: BookingsService) {}

  @Post('bookings/verify')
  @HttpCode(200)
  verify(@Body() dto: VerifyBookingDto) {
    return this.bookings.verify(dto);
  }

  @Staff(Role.MANAGER, Role.CASHIER)
  @Get('admin/bookings')
  list() {
    return this.bookings.list();
  }

  /** Until the hotel's booking system is connected, reception adds bookings here. */
  @Staff(Role.MANAGER, Role.CASHIER)
  @Post('admin/bookings')
  create(@Body() dto: CreateBookingDto) {
    return this.bookings.create(dto);
  }
}

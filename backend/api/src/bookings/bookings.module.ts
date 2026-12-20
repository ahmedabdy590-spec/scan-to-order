import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

@Module({ imports: [OrdersModule], controllers: [BookingsController], providers: [BookingsService] })
export class BookingsModule {}

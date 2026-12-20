import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module';
import { DarajaClient } from './mpesa/daraja.client';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({ imports: [OrdersModule], controllers: [PaymentsController], providers: [PaymentsService, DarajaClient] })
export class PaymentsModule {}

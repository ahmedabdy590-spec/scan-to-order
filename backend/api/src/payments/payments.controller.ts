import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Role } from '../generated/prisma/client';
import { Staff } from '../auth/roles.decorator';
import { CurrentUser, StaffUser } from '../auth/staff-user';
import { ManualPaymentDto, StkPushDto } from './payments.dto';
import { PaymentsService } from './payments.service';

@Controller()
export class PaymentsController {
  constructor(private payments: PaymentsService) {}

  /** Guest: send the M-Pesa PIN prompt for a served order. */
  @Post('payments/mpesa/stk')
  stk(@Body() dto: StkPushDto) {
    return this.payments.stkPush(dto);
  }

  /** Safaricom only. Always answers "accepted" so Safaricom does not retry forever. */
  @Post('payments/mpesa/callback')
  @HttpCode(200)
  async callback(@Body() body: any, @Query('key') key?: string) {
    await this.payments.handleCallback(body, key);
    return { ResultCode: 0, ResultDesc: 'Accepted' };
  }

  @Get('payments/:id')
  status(@Param('id') id: string) {
    return this.payments.status(id);
  }

  @Staff(Role.WAITER, Role.CASHIER, Role.MANAGER)
  @Post('admin/payments/manual')
  manual(@Body() dto: ManualPaymentDto, @CurrentUser() user: StaffUser) {
    return this.payments.manual(dto, user);
  }

  @Staff(Role.CASHIER, Role.MANAGER)
  @Get('admin/payments')
  list(@Query('date') date?: string) {
    return this.payments.list(date);
  }
}

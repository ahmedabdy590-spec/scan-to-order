import { Controller, Get, Query } from '@nestjs/common';
import { Role } from '../generated/prisma/client';
import { Staff } from '../auth/roles.decorator';
import { ReportsService } from './reports.service';

@Controller('admin/reports')
export class ReportsController {
  constructor(private reports: ReportsService) {}

  @Staff(Role.MANAGER, Role.CASHIER)
  @Get('daily')
  daily(@Query('date') date?: string) {
    return this.reports.daily(date);
  }
}

import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Staff } from '../auth/roles.decorator';
import { CurrentUser, StaffUser } from '../auth/staff-user';
import { AddItemsDto, CreateOrderDto, ListOrdersQuery, UpdateStatusDto } from './orders.dto';
import { OrdersService } from './orders.service';

@Controller()
export class OrdersController {
  constructor(private orders: OrdersService) {}

  // ---- Guest ----
  @Post('orders')
  create(@Body() dto: CreateOrderDto) {
    return this.orders.create(dto);
  }

  @Get('orders/:id')
  get(@Param('id') id: string) {
    return this.orders.get(id);
  }

  @Post('orders/:id/items')
  addItems(@Param('id') id: string, @Body() dto: AddItemsDto) {
    return this.orders.addItems(id, dto);
  }

  @Post('orders/:id/cancel')
  cancel(@Param('id') id: string) {
    return this.orders.guestCancel(id);
  }

  // ---- Staff ----
  @Staff()
  @Get('admin/orders')
  list(@Query() q: ListOrdersQuery) {
    return this.orders.list(q);
  }

  @Staff()
  @Patch('admin/orders/:id/status')
  setStatus(@Param('id') id: string, @Body() dto: UpdateStatusDto, @CurrentUser() user: StaffUser) {
    return this.orders.setStatus(id, dto.status, user);
  }
}

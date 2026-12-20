import { Body, Controller, Get, Header, Param, Patch, Post, StreamableFile } from '@nestjs/common';
import { Role } from '../generated/prisma/client';
import { Staff } from '../auth/roles.decorator';
import { LocationDto, UpdateLocationDto } from './locations.dto';
import { LocationsService } from './locations.service';

@Controller()
export class LocationsController {
  constructor(private locations: LocationsService) {}

  /** Guest: which table or room this QR code belongs to. */
  @Get('locations/by-token/:token')
  byToken(@Param('token') token: string) {
    return this.locations.byToken(token);
  }

  @Staff()
  @Get('admin/locations')
  list() {
    return this.locations.list();
  }

  @Staff(Role.MANAGER)
  @Get('admin/locations/qr-sheet')
  qrSheet() {
    return this.locations.qrSheet();
  }

  @Staff(Role.MANAGER)
  @Post('admin/locations')
  create(@Body() dto: LocationDto) {
    return this.locations.create(dto);
  }

  @Staff(Role.MANAGER)
  @Patch('admin/locations/:id')
  update(@Param('id') id: string, @Body() dto: UpdateLocationDto) {
    return this.locations.update(id, dto);
  }

  @Staff(Role.MANAGER)
  @Post('admin/locations/:id/regenerate-qr')
  regenerate(@Param('id') id: string) {
    return this.locations.regenerate(id);
  }

  @Staff(Role.MANAGER)
  @Get('admin/locations/:id/qr.png')
  @Header('Content-Type', 'image/png')
  async qr(@Param('id') id: string) {
    return new StreamableFile(await this.locations.qrPng(id));
  }
}

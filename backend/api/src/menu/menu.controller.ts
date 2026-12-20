import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { Role } from '../generated/prisma/client';
import { Staff } from '../auth/roles.decorator';
import { AvailabilityDto, CategoryDto, MenuItemDto, UpdateCategoryDto, UpdateMenuItemDto } from './menu.dto';
import { MenuService } from './menu.service';

@Controller()
export class MenuController {
  constructor(private menu: MenuService) {}

  @Get('menu')
  publicMenu() {
    return this.menu.publicMenu();
  }

  @Staff()
  @Get('admin/menu')
  fullMenu() {
    return this.menu.fullMenu();
  }

  @Staff(Role.MANAGER)
  @Post('admin/categories')
  createCategory(@Body() dto: CategoryDto) {
    return this.menu.createCategory(dto);
  }

  @Staff(Role.MANAGER)
  @Patch('admin/categories/:id')
  updateCategory(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return this.menu.updateCategory(id, dto);
  }

  @Staff(Role.MANAGER)
  @Delete('admin/categories/:id')
  deleteCategory(@Param('id') id: string) {
    return this.menu.deleteCategory(id);
  }

  @Staff(Role.MANAGER)
  @Post('admin/menu-items')
  createItem(@Body() dto: MenuItemDto) {
    return this.menu.createItem(dto);
  }

  @Staff(Role.MANAGER)
  @Patch('admin/menu-items/:id')
  updateItem(@Param('id') id: string, @Body() dto: UpdateMenuItemDto) {
    return this.menu.updateItem(id, dto);
  }

  /** Kitchen can mark a dish sold out (or back on) without editing anything else. */
  @Staff(Role.MANAGER, Role.KITCHEN)
  @Patch('admin/menu-items/:id/availability')
  availability(@Param('id') id: string, @Body() dto: AvailabilityDto) {
    return this.menu.updateItem(id, { available: dto.available });
  }

  @Staff(Role.MANAGER)
  @Delete('admin/menu-items/:id')
  deleteItem(@Param('id') id: string) {
    return this.menu.deleteItem(id);
  }
}

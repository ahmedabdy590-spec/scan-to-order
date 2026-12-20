import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CategoryDto, MenuItemDto, UpdateCategoryDto, UpdateMenuItemDto } from './menu.dto';

@Injectable()
export class MenuService {
  constructor(private prisma: PrismaService, private rt: RealtimeGateway) {}

  /** Guest menu: categories in order, only items that are available. */
  publicMenu() {
    return this.prisma.category.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        items: {
          where: { available: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          select: { id: true, name: true, description: true, priceKes: true, imageUrl: true, prepMinutes: true, tags: true },
        },
      },
    });
  }

  /** Staff menu editor: everything, including sold-out items. */
  fullMenu() {
    return this.prisma.category.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { items: { orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] } },
    });
  }

  async createCategory(dto: CategoryDto) {
    const c = await this.prisma.category.create({ data: dto });
    this.rt.menuUpdated();
    return c;
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    await this.ensureCategory(id);
    const c = await this.prisma.category.update({ where: { id }, data: dto });
    this.rt.menuUpdated();
    return c;
  }

  async deleteCategory(id: string) {
    await this.ensureCategory(id);
    if (await this.prisma.menuItem.count({ where: { categoryId: id } })) {
      throw new ConflictException('Move or delete the dishes in this category first');
    }
    await this.prisma.category.delete({ where: { id } });
    this.rt.menuUpdated();
    return { ok: true };
  }

  async createItem(dto: MenuItemDto) {
    await this.ensureCategory(dto.categoryId);
    const item = await this.prisma.menuItem.create({ data: dto });
    this.rt.menuUpdated();
    return item;
  }

  async updateItem(id: string, dto: UpdateMenuItemDto) {
    await this.ensureItem(id);
    if (dto.categoryId) await this.ensureCategory(dto.categoryId);
    const item = await this.prisma.menuItem.update({ where: { id }, data: dto });
    this.rt.menuUpdated();
    return item;
  }

  async deleteItem(id: string) {
    await this.ensureItem(id);
    if (await this.prisma.orderItem.count({ where: { menuItemId: id } })) {
      throw new ConflictException('This dish is on past orders. Mark it unavailable instead of deleting it.');
    }
    await this.prisma.menuItem.delete({ where: { id } });
    this.rt.menuUpdated();
    return { ok: true };
  }

  private async ensureCategory(id: string) {
    if (!(await this.prisma.category.findUnique({ where: { id } }))) throw new NotFoundException('Category not found');
  }
  private async ensureItem(id: string) {
    if (!(await this.prisma.menuItem.findUnique({ where: { id } }))) throw new NotFoundException('Dish not found');
  }
}

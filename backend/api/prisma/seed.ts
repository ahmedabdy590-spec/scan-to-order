/* Seeds a sample menu, 40 tables, 60 rooms, staff accounts and one booking.
 * Safe to run more than once: existing rows are updated, not duplicated.
 * Run: npx prisma db seed
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, LocationType, Role } from '../src/generated/prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL || process.env.DATABASE_URL }),
});

const token = () => randomBytes(8).toString('base64url'); // 11 chars, unguessable

type Item = [name: string, description: string, priceKes: number, prepMinutes: number, tags?: string[]];

const MENU: Record<string, Item[]> = {
  Breakfast: [
    ['Full Kenyan breakfast', 'Eggs, sausage, nduma, sweet potato, toast, fruit', 1200, 15],
    ['Mandazi & chai', 'Four mandazi with spiced Kenyan tea', 450, 5, ['vegetarian']],
    ['Spanish omelette', 'Three eggs, peppers, onion, toast', 750, 10, ['vegetarian']],
    ['Pancake stack', 'With honey, banana and cream', 650, 10, ['vegetarian']],
    ['Fresh fruit platter', 'Mango, pawpaw, pineapple, watermelon', 600, 5, ['vegan']],
  ],
  Mains: [
    ['Nyama choma (half kg)', 'Grilled goat, kachumbari, ugali', 1650, 30],
    ['Swahili chicken biryani', 'Spiced rice, raita, kachumbari', 1300, 20, ['spicy']],
    ['Tilapia wet fry', 'Whole fish in tomato stew, ugali or rice', 1500, 25],
    ['Beef stew & chapati', 'Slow-cooked beef, two chapati', 1100, 15],
    ['Pilau ya nyama', 'Coast-style spiced rice with beef', 1050, 15],
    ['Grilled chicken breast', 'Herb butter, mash, vegetables', 1350, 20],
    ['Vegetable curry', 'Coconut curry, rice, kachumbari', 900, 15, ['vegan']],
  ],
  'Grill & burgers': [
    ['Razana beef burger', '150 g patty, cheese, fries', 1150, 15],
    ['Chicken wings (8)', 'Peri-peri or barbecue', 950, 15, ['spicy']],
    ['Beef sirloin 250 g', 'Pepper sauce, fries, salad', 2200, 25],
    ['Club sandwich', 'Chicken, egg, bacon, fries', 1000, 10],
  ],
  'Light & sides': [
    ['Samosas (4)', 'Beef or vegetable', 450, 8],
    ['Bhajia', 'Spiced potato fritters, tamarind dip', 500, 10, ['vegetarian']],
    ['Caesar salad', 'With grilled chicken', 900, 10],
    ['Fries', 'Plain or masala', 350, 8, ['vegetarian']],
    ['Sukuma wiki', 'Sautéed greens', 250, 8, ['vegan']],
  ],
  Drinks: [
    ['Kenyan chai', 'Pot for one', 250, 3],
    ['Kenyan AA coffee', 'French press', 350, 4],
    ['Fresh passion juice', 'Glass', 350, 3, ['vegan']],
    ['Dawa', 'Lime, honey, ginger', 500, 3],
    ['Soda 500 ml', 'Coke, Fanta, Sprite', 150, 1],
    ['Mineral water 1 L', 'Still', 150, 1],
  ],
  Desserts: [
    ['Chocolate fudge cake', 'With vanilla ice cream', 650, 5, ['vegetarian']],
    ['Mango sorbet', 'Two scoops', 450, 3, ['vegan']],
    ['Fruit salad', 'Seasonal fruit', 400, 5, ['vegan']],
  ],
};

async function main() {
  // Menu
  let catOrder = 0;
  for (const [catName, items] of Object.entries(MENU)) {
    const category = await prisma.category.upsert({
      where: { name: catName },
      update: { sortOrder: catOrder },
      create: { name: catName, sortOrder: catOrder },
    });
    catOrder++;
    let i = 0;
    for (const [name, description, priceKes, prepMinutes, tags = []] of items) {
      await prisma.menuItem.upsert({
        where: { categoryId_name: { categoryId: category.id, name } },
        update: { description, priceKes, prepMinutes, tags, sortOrder: i },
        create: { name, description, priceKes, prepMinutes, tags, sortOrder: i, categoryId: category.id },
      });
      i++;
    }
  }

  // 40 tables and 60 rooms (101-130, 201-230) = 100 QR codes
  const labels: [LocationType, string][] = [];
  for (let t = 1; t <= 40; t++) labels.push([LocationType.TABLE, `Table ${t}`]);
  for (const floor of [1, 2]) for (let r = 1; r <= 30; r++) labels.push([LocationType.ROOM, `Room ${floor * 100 + r}`]);
  for (const [type, label] of labels) {
    await prisma.location.upsert({ where: { label }, update: {}, create: { type, label, qrToken: token() } });
  }

  // Staff accounts. Change these passwords after first login.
  const password = process.env.SEED_PASSWORD || 'Razana@2026';
  const hash = await bcrypt.hash(password, 10);
  const staff: [string, string, Role][] = [
    ['Admin', 'admin@razana.test', Role.ADMIN],
    ['Restaurant manager', 'manager@razana.test', Role.MANAGER],
    ['Kitchen', 'kitchen@razana.test', Role.KITCHEN],
    ['Waiter One', 'waiter@razana.test', Role.WAITER],
    ['Cashier', 'cashier@razana.test', Role.CASHIER],
  ];
  for (const [name, email, role] of staff) {
    await prisma.user.upsert({ where: { email }, update: {}, create: { name, email, role, passwordHash: hash } });
  }

  // One sample booking for testing pre-arrival orders
  const arrival = new Date();
  arrival.setDate(arrival.getDate() + 1);
  arrival.setHours(0, 0, 0, 0);
  await prisma.booking.upsert({
    where: { reference: 'RZN-1001' },
    update: { arrivalDate: arrival },
    create: { reference: 'RZN-1001', guestName: 'Test Guest', phone: '254708374149', roomLabel: 'Room 214', arrivalDate: arrival },
  });

  const counts = await Promise.all([prisma.menuItem.count(), prisma.location.count(), prisma.user.count()]);
  console.log(`Seeded ${counts[0]} menu items, ${counts[1]} tables and rooms, ${counts[2]} staff accounts.`);
  console.log(`Staff password for all seeded accounts: ${password}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

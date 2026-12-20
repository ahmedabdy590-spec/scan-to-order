// Prisma CLI settings (Prisma 7+). The CLI no longer reads .env on its own.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Migrations need the direct (non-pooled) Neon connection. Falls back to
    // DATABASE_URL, and to '' so `prisma generate` works without a database.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || '',
  },
});

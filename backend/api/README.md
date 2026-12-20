# Razana Hotel scan-to-order API

NestJS 12 + Prisma 7 + PostgreSQL (Neon). Guests scan the QR code on a table or room, order, get served, **then pay** (M-Pesa STK push, cash, card or room charge). Kitchen and staff screens update live over Socket.IO.

Versions: NestJS 12.7 (CLI 12.0), Prisma 7.10 with the `@prisma/adapter-pg` driver adapter, TypeScript 6.0. Needs Node 20.19+, 22.12+ or 24+ (Node 22.22.3+ or 24.15+ for the `nest generate` commands).

## Run it on your computer

Needs Node (see above) and a PostgreSQL database (a free Neon project works, or local Postgres).

```bash
cd backend/api
npm install
cp .env.example .env          # then fill DATABASE_URL and DIRECT_URL
npx prisma migrate dev        # creates the tables
npx prisma generate           # builds the Prisma client into src/generated/prisma (not run by migrate in Prisma 7)
npx prisma db seed            # sample menu, 40 tables, 60 rooms, staff accounts, booking RZN-1001
npm run start:dev             # http://localhost:3000/health
node scripts/smoke-test.mjs   # 45 end-to-end checks (needs MPESA_ENV=mock)
```

How Prisma 7 is wired here:

- `prisma/schema.prisma` uses the `prisma-client` generator; the client is generated into `src/generated/prisma` (git-ignored, rebuilt by `npm run build` and `npm run db:generate`). Import from there, not from `@prisma/client`.
- `prisma.config.ts` holds what the CLI needs: the schema and migrations paths, the seed command (`tsx prisma/seed.ts`) and the migration connection (`DIRECT_URL`, falling back to `DATABASE_URL`). It loads `.env` itself with `dotenv`.
- The running API connects with `DATABASE_URL` through `PrismaPg` in `src/prisma/prisma.service.ts`.
- `prisma migrate dev` no longer seeds or generates for you: run `npx prisma generate` and `npx prisma db seed` yourself (`npm run db:migrate` does migrate + generate).
- npm 11 asks before running install scripts; the ones Prisma and tsx need are already approved in `allowScripts` in `package.json`.

Seeded staff accounts (password `Razana@2026`, change it with `POST /auth/change-password`):
`admin@`, `manager@`, `kitchen@`, `waiter@`, `cashier@razana.test`.

With `MPESA_ENV=mock` no Safaricom keys are needed: a payment is confirmed 3 seconds after the prompt. Phone numbers ending in `0001` simulate a guest who cancels.

## How an order moves

```
PLACED → ACCEPTED → PREPARING → READY → SERVED → PAID
 guest     kitchen    kitchen    kitchen  waiter   guest pays (M-Pesa) or waiter/cashier records cash, card, room charge
```

- Payment is refused until the order is **SERVED**.
- The guest can add dishes until the bill is paid. If the food was already ready or served, the order goes back to PLACED (`round` goes up) so the kitchen sees the new dishes.
- The guest can cancel only while the order is PLACED. Staff can cancel unpaid orders.
- Prices always come from the database, never from the phone.

## API

Guest (no sign-in)

| Method | Path | Does |
|---|---|---|
| GET | `/locations/by-token/:token` | Table or room for a QR code |
| GET | `/menu` | Categories with available dishes |
| POST | `/orders` | `{ qrToken, items:[{menuItemId, quantity, note?}], guestName?, guestPhone?, notes? }` or with `bookingReference, bookingPhone, scheduledAt` instead of `qrToken` |
| GET | `/orders/:id` | Order with `balanceKes`, `canPay`, payments |
| POST | `/orders/:id/items` | Add dishes to the same bill |
| POST | `/orders/:id/cancel` | Cancel before the kitchen accepts |
| POST | `/bookings/verify` | `{ reference, phone }` before a pre-order |
| POST | `/payments/mpesa/stk` | `{ orderId, phone }` sends the PIN prompt (served orders only) |
| GET | `/payments/:id` | Payment status (asks Daraja if the callback is late) |
| POST | `/payments/mpesa/callback?key=` | Safaricom only |

Staff (header `Authorization: Bearer <accessToken>` from `POST /auth/login`)

| Method | Path | Roles |
|---|---|---|
| GET | `/auth/me`, POST `/auth/change-password` | any staff |
| GET | `/admin/orders?status=PLACED,ACCEPTED&date=YYYY-MM-DD` | any staff (default: open orders) |
| PATCH | `/admin/orders/:id/status` `{status}` | kitchen: ACCEPTED, PREPARING, READY · waiter: READY, SERVED, CANCELLED · manager: any |
| POST | `/admin/payments/manual` `{orderId, method: CASH\|CARD\|ROOM_CHARGE, amountKes?}` | waiter, cashier, manager |
| GET | `/admin/payments?date=` | cashier, manager |
| GET | `/admin/menu` | any staff |
| POST/PATCH/DELETE | `/admin/categories`, `/admin/menu-items` | manager |
| PATCH | `/admin/menu-items/:id/availability` `{available}` | kitchen, manager (sold out) |
| GET/POST/PATCH | `/admin/locations`, POST `/admin/locations/:id/regenerate-qr` | manager |
| GET | `/admin/locations/qr-sheet`, `/admin/locations/:id/qr.png` | manager (printing) |
| GET/POST | `/admin/bookings` | manager, cashier |
| GET/POST/PATCH | `/admin/users` | manager |
| GET | `/admin/reports/daily?date=` | manager, cashier |

ADMIN can do everything.

## Live updates (Socket.IO, same address as the API)

- Staff: `io(API_URL, { auth: { token } })` joins the `staff` room.
- Guest: `socket.emit('order:watch', orderId)`.
- Events: `order.created`, `order.updated`, `payment.updated` (payload is the order or payment), `menu.updated`.

## Deploy

**Neon**: create a project and database `razana`. Copy the *pooled* connection string into `DATABASE_URL` (the API uses it) and the direct one into `DIRECT_URL` (migrations and the seed use it). `&pgbouncer=true` is no longer needed with Prisma 7.

**Render**: New → Web Service from your GitHub repo (or New → Blueprint, which reads `render.yaml` at the top of the repo).
Root directory `backend/api`, Node 24 (set by `NODE_VERSION` in `render.yaml`), build `npm ci --include=dev && npm run build`, start `npm run start:prod` (runs migrations, then starts), health check `/health`. Add the variables from `.env.example`. Seed once from your computer with the Neon `DATABASE_URL`: `npx prisma db seed`.
Use the Starter plan for the live hotel: the free plan sleeps after 15 minutes and can miss M-Pesa callbacks.

## M-Pesa

1. Sandbox: create an app on developer.safaricom.co.ke, set `MPESA_ENV=sandbox`, `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE=174379`, `MPESA_PASSKEY` (from the sandbox test credentials), `MPESA_CALLBACK_URL=https://<your-render-app>.onrender.com/payments/mpesa/callback`, and a random `MPESA_CALLBACK_SECRET`. The callback must be public HTTPS, so test sandbox on Render, not on localhost.
2. Production: the hotel applies for Lipa na M-Pesa Online on its paybill or till and goes live on the Daraja portal. Set `MPESA_ENV=production` and the live keys. For a till, set `MPESA_TYPE=TILL`, `MPESA_TILL_NUMBER`, and `MPESA_SHORTCODE` to the store number Safaricom gives you.

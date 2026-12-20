# Razana Hotel - Scan to Order

QR code menu: guests scan the code on their table or room, browse the menu, and order without calling a waiter.

- `backend/api` - NestJS + Prisma API (menu, orders, bookings, M-Pesa payments, realtime updates, reports). See `backend/api/README.md`.
- `frontend/web` - React web app: guest menu and ordering, kitchen board, staff dashboard. See `frontend/web/README.md`.
- `design/razana-system-design.html` - system design page.

Guests pay after they have been served: M-Pesa from their phone, or cash, card or room charge recorded by staff.

Copy `backend/api/.env.example` to `backend/api/.env` and `frontend/web/.env.example` to `frontend/web/.env`, and fill in your own values. Never commit `.env`.

Run locally: start the API (`cd backend/api && npm install && npx prisma migrate deploy && npx prisma db seed && npm run start:dev`), then the web app (`cd frontend/web && npm install && npm run dev`).

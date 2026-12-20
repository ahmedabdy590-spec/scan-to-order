# Razana Hotel scan-to-order: web app

React 19 + Vite 8 + React Router 8, Axios for the API, Socket.IO for live updates, plain CSS (glass theme in `src/styles/theme.css`).

## Run it on your computer

Start the API first (see `backend/api/README.md`), then:

```bash
cd frontend/web
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:3000
npm run dev               # http://localhost:5173
```

Try it with the seeded data:

- Guest menu: open **Tables & QR** as the manager, or use any table link `http://localhost:5173/t/<qrToken>`.
- Staff sign-in: `http://localhost:5173/staff/login` with `manager@razana.test`, `kitchen@razana.test`, `waiter@razana.test` or `cashier@razana.test`, password `Razana@2026`.
- Pre-order: `http://localhost:5173/pre-order` with booking `RZN-1001` and phone `0708374149`.

## Pages

| Address | Who | What |
|---|---|---|
| `/t/:token` | Guest | Menu for that table or room, cart, place order, add dishes to an open order |
| `/order/:id` | Guest | Live order progress; "Pay your bill" with M-Pesa appears once served |
| `/pre-order` | Guest | Order before arrival with booking reference and phone |
| `/kitchen` | Kitchen, manager | Live board: New, Cooking, Ready for waiter, Scheduled; sound on new orders; sold-out switch |
| `/staff` | Waiter, cashier, manager | Orders with filters, mark served, take cash/card/room-charge payments, today's numbers |
| `/staff/report` | Cashier, manager | Day's takings by method, top dishes, payments list |
| `/staff/menu` | Manager (kitchen: on/off only) | Edit dishes, prices, categories |
| `/staff/qr` | Manager | Printable QR codes for every table and room, add tables/rooms, replace a code |
| `/staff/bookings` | Cashier, manager | Add bookings so guests can pre-order |
| `/staff/users` | Manager | Staff accounts, roles, passwords |

## Deploy on Vercel

New Project → import the GitHub repo → **Root Directory** `frontend/web` → Framework preset Vite (build `npm run build`, output `dist`).
Add the environment variable `VITE_API_URL=https://<your-api>.onrender.com`.
`vercel.json` sends every address to the app so links like `/t/abc123` work when opened directly.

Then on Render set the API's `WEB_ORIGIN` to your Vercel address (for example `https://razana-order.vercel.app`). The QR codes use that address, so set it before printing them.

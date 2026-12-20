// End-to-end check of the API. Needs the API running with MPESA_ENV=mock and a seeded database.
// Usage: node scripts/smoke-test.mjs [http://localhost:3000]
import { io } from 'socket.io-client';

const API = process.argv[2] || 'http://localhost:3000';
const PASSWORD = process.env.SEED_PASSWORD || 'Razana@2026';
let passed = 0;
let failed = 0;

const ok = (cond, label) => {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}`); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, path, body, token) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json };
}
const login = async (who) => (await call('POST', '/auth/login', { email: `${who}@razana.test`, password: PASSWORD })).body.accessToken;

console.log('Staff sign-in');
const [kitchen, waiter, cashier, manager] = await Promise.all(['kitchen', 'waiter', 'cashier', 'manager'].map(login));
ok(kitchen && waiter && cashier && manager, 'kitchen, waiter, cashier and manager can sign in');
ok((await call('POST', '/auth/login', { email: 'waiter@razana.test', password: 'wrong-pass' })).status === 401, 'wrong password is refused');
ok((await call('GET', '/admin/orders')).status === 401, 'staff routes need sign-in');

console.log('QR code and menu');
const locations = (await call('GET', '/admin/locations', null, manager)).body;
ok(locations.length === 100, '100 tables and rooms');
const table = locations.find((l) => l.label === 'Table 12');
const room = locations.find((l) => l.label === 'Room 214');
const byToken = (await call('GET', `/locations/by-token/${table.qrToken}`)).body;
ok(byToken.label === 'Table 12', 'QR token resolves to Table 12');
ok((await call('GET', '/locations/by-token/not-a-token')).status === 404, 'unknown QR token is refused');
const menu = (await call('GET', '/menu')).body;
const items = menu.flatMap((c) => c.items);
ok(items.length === 30, 'menu has 30 dishes');
const choma = items.find((i) => i.name.startsWith('Nyama choma'));
const chai = items.find((i) => i.name === 'Kenyan chai');
const fries = items.find((i) => i.name === 'Fries');

console.log('Live updates');
const staffSock = io(API, { auth: { token: kitchen }, transports: ['websocket'] });
const guestSock = io(API, { transports: ['websocket'] });
const staffEvents = [];
const guestEvents = [];
staffSock.onAny((e, d) => staffEvents.push([e, d]));
guestSock.onAny((e, d) => guestEvents.push([e, d]));
await sleep(500);

console.log('Dine-in order, pay after serving');
let r = await call('POST', '/orders', { qrToken: table.qrToken, items: [{ menuItemId: choma.id, quantity: 2 }, { menuItemId: chai.id, quantity: 1, note: 'no sugar' }], guestName: 'Amina' });
let order = r.body;
ok(r.status === 201 && order.status === 'PLACED', 'order goes straight to the kitchen (PLACED)');
ok(order.totalKes === choma.priceKes * 2 + chai.priceKes, `server works out the total (KES ${order.totalKes})`);
ok(order.canPay === false, 'bill is not open yet');
guestSock.emit('order:watch', order.id);
await sleep(300);
ok(staffEvents.some(([e, d]) => e === 'order.created' && d.id === order.id), 'kitchen screen got order.created');

r = await call('POST', '/payments/mpesa/stk', { orderId: order.id, phone: '0708374149' });
ok(r.status === 409, `M-Pesa refused before serving: "${r.body.message}"`);
r = await call('POST', '/admin/payments/manual', { orderId: order.id, method: 'CASH' }, cashier);
ok(r.status === 409, 'cash refused before serving too');

for (const s of ['ACCEPTED', 'PREPARING', 'READY']) {
  r = await call('PATCH', `/admin/orders/${order.id}/status`, { status: s }, kitchen);
  ok(r.status === 200 && r.body.status === s, `kitchen sets ${s}`);
}
ok((await call('PATCH', `/admin/orders/${order.id}/status`, { status: 'SERVED' }, kitchen)).status === 403, 'kitchen cannot mark served');
ok((await call('PATCH', `/admin/orders/${order.id}/status`, { status: 'PREPARING' }, kitchen)).status === 409, 'kitchen cannot move an order backwards');
r = await call('PATCH', `/admin/orders/${order.id}/status`, { status: 'SERVED' }, waiter);
ok(r.body.status === 'SERVED' && r.body.canPay === true, 'waiter serves, bill opens');
ok(guestEvents.some(([e, d]) => e === 'order.updated' && d.status === 'SERVED'), 'guest phone was told the order is served');

console.log('Guest adds more before paying');
r = await call('POST', `/orders/${order.id}/items`, { items: [{ menuItemId: fries.id, quantity: 1 }] });
ok(r.body.status === 'PLACED' && r.body.round === 2 && r.body.canPay === false, 'extra dishes send the order back to the kitchen (round 2)');
ok(r.body.totalKes === order.totalKes + fries.priceKes, 'one bill includes the new dish');
await call('PATCH', `/admin/orders/${order.id}/status`, { status: 'READY' }, kitchen);
r = await call('PATCH', `/admin/orders/${order.id}/status`, { status: 'SERVED' }, waiter);
ok(r.body.canPay, 'served again, bill open');
const total = r.body.totalKes;

r = await call('POST', '/payments/mpesa/stk', { orderId: order.id, phone: '0708374149' });
ok(r.status === 201 && r.body.status === 'PENDING', `M-Pesa prompt sent: "${r.body.message}"`);
const paymentId = r.body.paymentId;
ok((await call('POST', '/payments/mpesa/stk', { orderId: order.id, phone: '0708374149' })).status === 409, 'second prompt refused while one is waiting');
ok((await call('POST', `/orders/${order.id}/items`, { items: [{ menuItemId: fries.id, quantity: 1 }] })).status === 409, 'cannot add dishes while paying');
await sleep(3800);
const pay = (await call('GET', `/payments/${paymentId}`)).body;
ok(pay.status === 'PAID' && pay.amountKes === total && pay.mpesaReceipt, `payment PAID, receipt ${pay.mpesaReceipt}`);
order = (await call('GET', `/orders/${order.id}`)).body;
ok(order.status === 'PAID' && order.balanceKes === 0, 'order closed as PAID');
ok(guestEvents.some(([e, d]) => e === 'payment.updated' && d.status === 'PAID'), 'guest phone got payment.updated');

console.log('Failed M-Pesa, then cash');
r = await call('POST', '/orders', { qrToken: table.qrToken, items: [{ menuItemId: chai.id, quantity: 2 }] });
const o2 = r.body;
await call('PATCH', `/admin/orders/${o2.id}/status`, { status: 'SERVED' }, waiter);
r = await call('POST', '/payments/mpesa/stk', { orderId: o2.id, phone: '0700000001' });
await sleep(3800);
ok((await call('GET', `/payments/${r.body.paymentId}`)).body.status === 'FAILED', 'cancelled prompt is recorded as FAILED');
ok((await call('GET', `/orders/${o2.id}`)).body.canPay === true, 'bill stays open after a failed payment');
r = await call('POST', '/admin/payments/manual', { orderId: o2.id, method: 'CASH' }, cashier);
ok(r.body.status === 'PAID', 'cashier records cash, order PAID');

console.log('Room service charged to the room');
r = await call('POST', '/orders', { qrToken: room.qrToken, items: [{ menuItemId: choma.id, quantity: 1 }] });
ok(r.body.type === 'ROOM_SERVICE', 'room QR makes a room-service order');
const o3 = r.body;
await call('PATCH', `/admin/orders/${o3.id}/status`, { status: 'SERVED' }, waiter);
r = await call('POST', '/admin/payments/manual', { orderId: o3.id, method: 'ROOM_CHARGE' }, waiter);
ok(r.body.status === 'PAID', 'charged to room');

console.log('Pre-order before arrival');
ok((await call('POST', '/bookings/verify', { reference: 'RZN-1001', phone: '0700000000' })).status === 404, 'wrong phone for booking is refused');
r = await call('POST', '/bookings/verify', { reference: 'rzn-1001', phone: '0708374149' });
ok(r.status === 200 && r.body.roomLabel === 'Room 214', 'booking found by reference and phone');
const when = new Date(Date.now() + 30 * 3600_000).toISOString();
r = await call('POST', '/orders', { bookingReference: 'RZN-1001', bookingPhone: '0708374149', scheduledAt: when, items: [{ menuItemId: chai.id, quantity: 1 }] });
ok(r.status === 201 && r.body.type === 'PRE_ARRIVAL' && r.body.scheduledLater && r.body.location?.label === 'Room 214', 'pre-arrival order is scheduled for Room 214');

console.log('Sold out and guest cancel');
await call('PATCH', `/admin/menu-items/${fries.id}/availability`, { available: false }, kitchen);
ok(!(await call('GET', '/menu')).body.flatMap((c) => c.items).some((i) => i.id === fries.id), 'sold-out dish hidden from guests');
ok((await call('POST', '/orders', { qrToken: table.qrToken, items: [{ menuItemId: fries.id, quantity: 1 }] })).status === 409, 'ordering a sold-out dish is refused');
await call('PATCH', `/admin/menu-items/${fries.id}/availability`, { available: true }, kitchen);
r = await call('POST', '/orders', { qrToken: table.qrToken, items: [{ menuItemId: chai.id, quantity: 1 }] });
ok((await call('POST', `/orders/${r.body.id}/cancel`)).body.status === 'CANCELLED', 'guest can cancel before the kitchen accepts');

console.log('Security and reports');
ok((await call('POST', '/payments/mpesa/callback?key=wrong', { Body: {} })).status === 403, 'callback with wrong key is refused');
ok((await call('POST', '/orders', { qrToken: table.qrToken, items: [{ menuItemId: chai.id, quantity: 1, priceKes: 1 }] })).status === 400, 'guest cannot send prices');
ok((await call('GET', '/admin/reports/daily', null, waiter)).status === 403, 'waiter cannot see the sales report');
const rep = (await call('GET', '/admin/reports/daily', null, manager)).body;
ok(rep.salesKes >= total && rep.topItems.length > 0, `daily report: KES ${rep.salesKes} from ${rep.orders} orders, top dish ${rep.topItems[0]?.name}`);
ok((await call('GET', '/admin/locations/qr-sheet', null, manager)).body[0]?.qrDataUrl?.startsWith('data:image/png'), 'QR sheet for printing');

staffSock.close();
guestSock.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

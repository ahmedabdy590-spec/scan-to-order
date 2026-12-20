export const kes = (n) => `KES ${Number(n || 0).toLocaleString('en-KE')}`;

export const time = (d) =>
  new Date(d).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nairobi' });

export const dateTime = (d) =>
  new Date(d).toLocaleString('en-KE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nairobi' });

export const minutesSince = (d) => Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));

/** Today's date in Nairobi as YYYY-MM-DD */
export const todayNairobi = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(new Date());

export const STATUS_LABEL = {
  PLACED: 'Order received',
  ACCEPTED: 'Accepted',
  PREPARING: 'Being prepared',
  READY: 'Ready',
  SERVED: 'Served',
  PAID: 'Paid',
  CANCELLED: 'Cancelled',
};

export const METHOD_LABEL = { MPESA: 'M-Pesa', CASH: 'Cash', CARD: 'Card', ROOM_CHARGE: 'Room charge' };

/** Light check before sending: 07XX XXX XXX, 01XX XXX XXX or +254... */
export const looksLikeKenyanPhone = (v) => /^(?:\+?254|0)?[17]\d{8}$/.test((v || '').replace(/[\s-]/g, ''));

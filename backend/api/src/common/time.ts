/** Kenya is UTC+3 all year (no daylight saving). */
const NAIROBI_OFFSET = '+03:00';

/** Start and end of a Nairobi calendar day. `date` is YYYY-MM-DD; default today in Nairobi. */
export function nairobiDayRange(date?: string): { from: Date; to: Date; date: string } {
  const d = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : nairobiDate(new Date());
  const from = new Date(`${d}T00:00:00${NAIROBI_OFFSET}`);
  return { from, to: new Date(from.getTime() + 24 * 3600 * 1000), date: d };
}

/** YYYY-MM-DD in Nairobi for a moment in time. */
export function nairobiDate(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

/** YYYYMMDDHHmmss in Nairobi time, the format Daraja expects. */
export function darajaTimestamp(at = new Date()): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Nairobi',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}${p.month}${p.day}${p.hour}${p.minute}${p.second}`;
}

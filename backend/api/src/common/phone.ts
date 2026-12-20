import { BadRequestException } from '@nestjs/common';

/** Turns 0712 345 678, +254712345678, 254712345678 or 0110 123 456 into 2547XXXXXXXX / 2541XXXXXXXX. */
export function normalizeKenyanPhone(input: string): string {
  const digits = (input || '').replace(/\D/g, '');
  let n = digits;
  if (n.startsWith('0') && n.length === 10) n = '254' + n.slice(1);
  else if ((n.startsWith('7') || n.startsWith('1')) && n.length === 9) n = '254' + n;
  if (!/^254[17]\d{8}$/.test(n)) {
    throw new BadRequestException('Enter a Safaricom number like 0712 345 678');
  }
  return n;
}

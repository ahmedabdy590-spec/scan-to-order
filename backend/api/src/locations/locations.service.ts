import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import * as QRCode from 'qrcode';
import { PrismaService } from '../prisma/prisma.service';
import { webOrigins } from '../common/origins';
import { LocationDto, UpdateLocationDto } from './locations.dto';

const newToken = () => randomBytes(8).toString('base64url');

@Injectable()
export class LocationsService {
  constructor(private prisma: PrismaService) {}

  /** The link printed in the QR code: <web app>/t/<token> */
  guestUrl(qrToken: string) {
    return `${webOrigins()[0]}/t/${qrToken}`;
  }

  async byToken(qrToken: string) {
    const loc = await this.prisma.location.findUnique({ where: { qrToken } });
    if (!loc || !loc.active) throw new NotFoundException('This QR code is not active. Please ask a member of staff.');
    return { id: loc.id, type: loc.type, label: loc.label };
  }

  async list() {
    const rows = await this.prisma.location.findMany({ orderBy: [{ type: 'asc' }, { label: 'asc' }] });
    return rows
      .sort((a, b) => a.type.localeCompare(b.type) || a.label.localeCompare(b.label, 'en', { numeric: true }))
      .map((l) => ({ ...l, guestUrl: this.guestUrl(l.qrToken) }));
  }

  async create(dto: LocationDto) {
    if (await this.prisma.location.findUnique({ where: { label: dto.label } })) throw new ConflictException('That name is already used');
    const l = await this.prisma.location.create({ data: { ...dto, qrToken: newToken() } });
    return { ...l, guestUrl: this.guestUrl(l.qrToken) };
  }

  async update(id: string, dto: UpdateLocationDto) {
    await this.get(id);
    const l = await this.prisma.location.update({ where: { id }, data: dto });
    return { ...l, guestUrl: this.guestUrl(l.qrToken) };
  }

  /** New QR code for a table or room; the old printed code stops working. */
  async regenerate(id: string) {
    await this.get(id);
    const l = await this.prisma.location.update({ where: { id }, data: { qrToken: newToken() } });
    return { ...l, guestUrl: this.guestUrl(l.qrToken) };
  }

  async qrPng(id: string): Promise<Buffer> {
    const l = await this.get(id);
    return QRCode.toBuffer(this.guestUrl(l.qrToken), { width: 600, margin: 2, color: { dark: '#3b2f2a', light: '#ffffff' } });
  }

  /** Every active table and room with its QR as a data URL, for a printable sheet. */
  async qrSheet() {
    const rows = (await this.list()).filter((l) => l.active);
    return Promise.all(
      rows.map(async (l) => ({
        id: l.id,
        type: l.type,
        label: l.label,
        guestUrl: l.guestUrl,
        qrDataUrl: await QRCode.toDataURL(l.guestUrl, { width: 400, margin: 2, color: { dark: '#3b2f2a', light: '#ffffff' } }),
      })),
    );
  }

  private async get(id: string) {
    const l = await this.prisma.location.findUnique({ where: { id } });
    if (!l) throw new NotFoundException('Table or room not found');
    return l;
  }
}

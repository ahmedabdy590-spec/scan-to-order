import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { ChangePasswordDto, CreateUserDto, LoginDto, UpdateUserDto } from './auth.dto';
import { StaffUser } from './staff-user';

const publicUser = { id: true, name: true, email: true, role: true, active: true, createdAt: true } as const;

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  async login({ email, password }: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || !user.active || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Wrong email or password');
    }
    const payload: StaffUser = { sub: user.id, name: user.name, role: user.role };
    return {
      accessToken: await this.jwt.signAsync(payload),
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    };
  }

  me(id: string) {
    return this.prisma.user.findUniqueOrThrow({ where: { id }, select: publicUser });
  }

  async changePassword(id: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new BadRequestException('Current password is wrong');
    }
    await this.prisma.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(dto.newPassword, 10) } });
    return { ok: true };
  }

  listUsers() {
    return this.prisma.user.findMany({ select: publicUser, orderBy: { name: 'asc' } });
  }

  async createUser(dto: CreateUserDto) {
    const email = dto.email.toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) throw new ConflictException('Email already used');
    return this.prisma.user.create({
      data: { name: dto.name, email, role: dto.role, passwordHash: await bcrypt.hash(dto.password, 10) },
      select: publicUser,
    });
  }

  async updateUser(id: string, dto: UpdateUserDto) {
    if (!(await this.prisma.user.findUnique({ where: { id } }))) throw new NotFoundException();
    const { password, ...rest } = dto;
    return this.prisma.user.update({
      where: { id },
      data: { ...rest, ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}) },
      select: publicUser,
    });
  }
}

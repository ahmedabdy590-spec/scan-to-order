import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../generated/prisma/client';
import { ROLES_KEY } from './roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]) || [];
    const user = ctx.switchToHttp().getRequest().user;
    if (!user) return false;
    if (roles.length === 0 || user.role === Role.ADMIN || roles.includes(user.role)) return true;
    throw new ForbiddenException('Your role cannot do this');
  }
}

import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Role } from '../generated/prisma/client';

/** What is inside a staff JWT. */
export interface StaffUser {
  sub: string;
  name: string;
  role: Role;
}

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): StaffUser => ctx.switchToHttp().getRequest().user,
);

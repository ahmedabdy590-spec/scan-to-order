import { SetMetadata, UseGuards, applyDecorators } from '@nestjs/common';
import { Role } from '../generated/prisma/client';
import { JwtAuthGuard } from './jwt.guard';
import { RolesGuard } from './roles.guard';

export const ROLES_KEY = 'roles';

/** Staff-only route. With no roles listed, any signed-in staff member may call it. ADMIN may call everything. */
export const Staff = (...roles: Role[]) =>
  applyDecorators(SetMetadata(ROLES_KEY, roles), UseGuards(JwtAuthGuard, RolesGuard));

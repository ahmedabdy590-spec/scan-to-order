import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { Role } from '../generated/prisma/client';
import { AuthService } from './auth.service';
import { ChangePasswordDto, CreateUserDto, LoginDto, UpdateUserDto } from './auth.dto';
import { Staff } from './roles.decorator';
import { CurrentUser, StaffUser } from './staff-user';

@Controller()
export class AuthController {
  constructor(private auth: AuthService) {}

  @Post('auth/login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Staff()
  @Get('auth/me')
  me(@CurrentUser() user: StaffUser) {
    return this.auth.me(user.sub);
  }

  @Staff()
  @Post('auth/change-password')
  changePassword(@CurrentUser() user: StaffUser, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(user.sub, dto);
  }

  @Staff(Role.MANAGER)
  @Get('admin/users')
  list() {
    return this.auth.listUsers();
  }

  @Staff(Role.MANAGER)
  @Post('admin/users')
  create(@Body() dto: CreateUserDto) {
    return this.auth.createUser(dto);
  }

  @Staff(Role.MANAGER)
  @Patch('admin/users/:id')
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.auth.updateUser(id, dto);
  }
}

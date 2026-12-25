import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';
import { UserRole } from '../generated/prisma/client.js';
import { DentistsService } from './dentists.service.js';
import { UpdateWorkingHoursDto } from './dto/update-working-hours.dto.js';

@Controller('dentists')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DentistsController {
  constructor(private readonly dentists: DentistsService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.dentists.findAll(user);
  }

  @Get(':id/working-hours')
  getWorkingHours(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.dentists.getWorkingHours(id, user);
  }

  @Patch(':id/working-hours')
  @Roles(UserRole.RECEPTIONIST)
  updateWorkingHours(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateWorkingHoursDto,
  ) {
    return this.dentists.updateWorkingHours(id, dto);
  }
}

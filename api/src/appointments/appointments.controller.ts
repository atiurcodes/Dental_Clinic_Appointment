import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';
import { UserRole } from '../generated/prisma/client.js';
import { AppointmentsService } from './appointments.service.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import { RescheduleAppointmentDto } from './dto/reschedule-appointment.dto.js';
import { UpdateStatusDto } from './dto/update-status.dto.js';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get('availability')
  getAvailability(
    @Query('dentistId', ParseIntPipe) dentistId: number,
    @Query('date') date: string,
    @Query('treatmentId', ParseIntPipe) treatmentId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.appointments.getAvailability(dentistId, date, treatmentId, user);
  }

  @Get('appointments')
  findByDate(
    @Query('date') date: string,
    @Query('dentistId', new ParseIntPipe({ optional: true })) dentistId: number | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.appointments.findByDate(date, dentistId, user);
  }

  @Post('appointments')
  @Roles(UserRole.RECEPTIONIST)
  create(@Body() dto: CreateAppointmentDto) {
    return this.appointments.create(dto);
  }

  @Patch('appointments/:id/reschedule')
  @Roles(UserRole.RECEPTIONIST)
  reschedule(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RescheduleAppointmentDto,
  ) {
    return this.appointments.reschedule(id, dto);
  }

  @Patch('appointments/:id/status')
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.appointments.updateStatus(id, dto, user);
  }
}

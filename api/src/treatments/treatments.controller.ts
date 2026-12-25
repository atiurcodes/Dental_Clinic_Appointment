import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('treatments')
@UseGuards(JwtAuthGuard)
export class TreatmentsController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  findAll() {
    return this.db.treatment.findMany({
      orderBy: { durationMinutes: 'asc' },
    });
  }
}

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthUser } from '../auth/types/auth-user.type.js';
import {
  intervalsOverlap,
  timeToMinutes,
  utcToDhakaParts,
} from '../common/clinic-time.js';
import { UserRole } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateWorkingHoursDto } from './dto/update-working-hours.dto.js';

@Injectable()
export class DentistsService {
  constructor(private readonly db: PrismaService) {}

  async findAll(user: AuthUser) {
    if (user.role === UserRole.DENTIST) {
      if (!user.dentistId) {
        throw new ForbiddenException('Dentist profile not linked.');
      }
      return this.db.dentist.findMany({
        where: { id: user.dentistId, active: true },
        include: { workingHours: { orderBy: { weekday: 'asc' } } },
      });
    }

    return this.db.dentist.findMany({
      where: { active: true },
      orderBy: { id: 'asc' },
      include: { workingHours: { orderBy: { weekday: 'asc' } } },
    });
  }

  async getWorkingHours(dentistId: number, user: AuthUser) {
    if (user.role === UserRole.DENTIST && user.dentistId !== dentistId) {
      throw new ForbiddenException('You can only view your own working hours.');
    }

    const dentist = await this.db.dentist.findUnique({
      where: { id: dentistId },
      include: { workingHours: { orderBy: { weekday: 'asc' } } },
    });
    if (!dentist) {
      throw new NotFoundException(`Dentist #${dentistId} not found.`);
    }

    return dentist;
  }

  async updateWorkingHours(dentistId: number, dto: UpdateWorkingHoursDto) {
    // 1. Validate schedule structure before locking
    const seenWeekdays = new Set<number>();
    for (const day of dto.days) {
      if (seenWeekdays.has(day.weekday)) {
        throw new BadRequestException(`Duplicate weekday ${day.weekday}.`);
      }
      seenWeekdays.add(day.weekday);

      const startMin = timeToMinutes(day.startLocal);
      const endMin = timeToMinutes(day.endLocal);
      if (startMin >= endMin) {
        throw new BadRequestException(
          `Weekday ${day.weekday}: startLocal must be before endLocal.`,
        );
      }

      const hasBreakStart = Boolean(day.breakStartLocal);
      const hasBreakEnd = Boolean(day.breakEndLocal);
      if (hasBreakStart !== hasBreakEnd) {
        throw new BadRequestException(
          `Weekday ${day.weekday}: breakStartLocal and breakEndLocal must both be provided or both omitted.`,
        );
      }

      if (day.breakStartLocal && day.breakEndLocal) {
        const bStart = timeToMinutes(day.breakStartLocal);
        const bEnd = timeToMinutes(day.breakEndLocal);
        if (bStart >= bEnd || bStart < startMin || bEnd > endMin) {
          throw new BadRequestException(
            `Weekday ${day.weekday}: break must be valid and inside working hours.`,
          );
        }
      }
    }

    const dayMap = new Map(dto.days.map((d) => [d.weekday, d]));

    // 2. Lock dentist row in transaction & check future non-cancelled appointments
    return this.db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM dentists WHERE id = ${dentistId} FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new NotFoundException(`Dentist #${dentistId} not found.`);
      }

      const now = new Date();
      const futureAppointments = await tx.appointment.findMany({
        where: {
          dentistId,
          status: { not: 'CANCELLED' },
          endsAt: { gt: now },
        },
        orderBy: { startsAt: 'asc' },
      });

      for (const appt of futureAppointments) {
        const startParts = utcToDhakaParts(appt.startsAt);
        const endParts = utcToDhakaParts(appt.endsAt);
        const newDay = dayMap.get(startParts.weekday);

        if (!newDay) {
          throw new ConflictException({
            code: 'WORKING_HOURS_CONFLICT',
            message: `Cannot remove working day ${startParts.dateStr}; an active appointment exists.`,
          });
        }

        // Same-day scope check in clinic local time
        if (startParts.dateStr !== endParts.dateStr) {
          throw new ConflictException({
            code: 'WORKING_HOURS_CONFLICT',
            message: 'Existing appointment spans across midnight.',
          });
        }

        const workStart = timeToMinutes(newDay.startLocal);
        const workEnd = timeToMinutes(newDay.endLocal);
        if (startParts.minutes < workStart || endParts.minutes > workEnd) {
          throw new ConflictException({
            code: 'WORKING_HOURS_CONFLICT',
            message: `Future appointment on ${startParts.dateStr} (${startParts.hhmm}–${endParts.hhmm}) falls outside the proposed working hours.`,
          });
        }

        if (newDay.breakStartLocal && newDay.breakEndLocal) {
          const bStart = timeToMinutes(newDay.breakStartLocal);
          const bEnd = timeToMinutes(newDay.breakEndLocal);
          if (intervalsOverlap(startParts.minutes, endParts.minutes, bStart, bEnd)) {
            throw new ConflictException({
              code: 'WORKING_HOURS_CONFLICT',
              message: `Future appointment on ${startParts.dateStr} (${startParts.hhmm}–${endParts.hhmm}) overlaps the proposed break.`,
            });
          }
        }
      }

      await tx.workingHour.deleteMany({ where: { dentistId } });
      if (dto.days.length > 0) {
        await tx.workingHour.createMany({
          data: dto.days.map((d) => ({
            dentistId,
            weekday: d.weekday,
            startLocal: d.startLocal,
            endLocal: d.endLocal,
            breakStartLocal: d.breakStartLocal ?? null,
            breakEndLocal: d.breakEndLocal ?? null,
          })),
        });
      }

      return tx.dentist.findUnique({
        where: { id: dentistId },
        include: { workingHours: { orderBy: { weekday: 'asc' } } },
      });
    });
  }
}

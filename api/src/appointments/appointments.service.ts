import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthUser } from '../auth/types/auth-user.type.js';
import {
  dhakaLocalToUtc,
  intervalsOverlap,
  minutesToTime,
  timeToMinutes,
  utcToDhakaParts,
} from '../common/clinic-time.js';
import { AppointmentStatus, Prisma, UserRole } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import { RescheduleAppointmentDto } from './dto/reschedule-appointment.dto.js';
import { UpdateStatusDto } from './dto/update-status.dto.js';

const SLOT_STEP_MINUTES = 15;

const VALID_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  BOOKED: ['CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CHECKED_IN: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

@Injectable()
export class AppointmentsService {
  constructor(private readonly db: PrismaService) {}

  private assertValidDateString(dateStr: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      throw new BadRequestException('date must be YYYY-MM-DD.');
    }
    const parsed = dhakaLocalToUtc(dateStr, '12:00');
    if (Number.isNaN(parsed.getTime()) || utcToDhakaParts(parsed).dateStr !== dateStr) {
      throw new BadRequestException(`Invalid calendar date: ${dateStr}`);
    }
  }

  private isPgExclusionViolation(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const anyErr = err as { code?: string; message?: string; cause?: { code?: string }; meta?: { code?: string } };
    return (
      anyErr.code === '23P01' ||
      anyErr.cause?.code === '23P01' ||
      anyErr.meta?.code === '23P01' ||
      (typeof anyErr.message === 'string' && anyErr.message.includes('appointments_no_overlap'))
    );
  }

  private async validateScheduleWindow(
    tx: Prisma.TransactionClient,
    dentistId: number,
    dateStr: string,
    startLocal: string,
    durationMinutes: number,
    excludeAppointmentId?: number,
  ) {
    const startsAt = dhakaLocalToUtc(dateStr, startLocal);
    const endsAt = new Date(startsAt.getTime() + durationMinutes * 60_000);
    const now = new Date();

    if (startsAt <= now) {
      throw new BadRequestException('Appointments cannot be booked in the past.');
    }

    const startParts = utcToDhakaParts(startsAt);
    const endParts = utcToDhakaParts(endsAt);

    if (startParts.dateStr !== endParts.dateStr) {
      throw new BadRequestException('Appointment cannot cross midnight.');
    }

    const workingHour = await tx.workingHour.findUnique({
      where: {
        dentistId_weekday: { dentistId, weekday: startParts.weekday },
      },
    });

    if (!workingHour) {
      throw new BadRequestException('Dentist does not work on the selected day.');
    }

    const workStart = timeToMinutes(workingHour.startLocal);
    const workEnd = timeToMinutes(workingHour.endLocal);
    const reqStart = startParts.minutes;
    const reqEnd = reqStart + durationMinutes;

    if (reqStart < workStart || reqEnd > workEnd) {
      throw new BadRequestException(
        `Appointment must fit within working hours (${workingHour.startLocal}–${workingHour.endLocal}).`,
      );
    }

    if (workingHour.breakStartLocal && workingHour.breakEndLocal) {
      const breakStart = timeToMinutes(workingHour.breakStartLocal);
      const breakEnd = timeToMinutes(workingHour.breakEndLocal);
      if (intervalsOverlap(reqStart, reqEnd, breakStart, breakEnd)) {
        throw new BadRequestException(
          `Appointment cannot overlap the dentist break (${workingHour.breakStartLocal}–${workingHour.breakEndLocal}).`,
        );
      }
    }

    const overlapping = await tx.appointment.findFirst({
      where: {
        dentistId,
        status: { not: 'CANCELLED' },
        id: excludeAppointmentId ? { not: excludeAppointmentId } : undefined,
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
      },
    });

    if (overlapping) {
      throw new ConflictException({
        code: 'SLOT_CONFLICT',
        message: 'That time was just booked. Choose another free slot.',
      });
    }

    return { startsAt, endsAt };
  }

  async getAvailability(dentistId: number, dateStr: string, treatmentId: number, user: AuthUser) {
    if (user.role === UserRole.DENTIST && user.dentistId !== dentistId) {
      throw new ForbiddenException('You can only view your own availability.');
    }
    this.assertValidDateString(dateStr);

    const [dentist, treatment] = await Promise.all([
      this.db.dentist.findUnique({ where: { id: dentistId } }),
      this.db.treatment.findUnique({ where: { id: treatmentId } }),
    ]);

    if (!dentist || !dentist.active) {
      throw new NotFoundException(`Dentist #${dentistId} not found.`);
    }
    if (!treatment) {
      throw new NotFoundException(`Treatment #${treatmentId} not found.`);
    }

    const noonUtc = dhakaLocalToUtc(dateStr, '12:00');
    const weekday = utcToDhakaParts(noonUtc).weekday;

    const workingHour = await this.db.workingHour.findUnique({
      where: { dentistId_weekday: { dentistId, weekday } },
    });

    if (!workingHour) {
      return {
        date: dateStr,
        timezone: 'Asia/Dhaka',
        dentistId,
        treatment,
        workingHour: null,
        slots: [],
      };
    }

    const dayStartUtc = dhakaLocalToUtc(dateStr, '00:00');
    const dayEndUtc = new Date(dayStartUtc.getTime() + 24 * 60 * 60 * 1000);

    const existing = await this.db.appointment.findMany({
      where: {
        dentistId,
        status: { not: 'CANCELLED' },
        startsAt: { lt: dayEndUtc },
        endsAt: { gt: dayStartUtc },
      },
      select: { startsAt: true, endsAt: true },
    });

    const workStart = timeToMinutes(workingHour.startLocal);
    const workEnd = timeToMinutes(workingHour.endLocal);
    const breakStart = workingHour.breakStartLocal ? timeToMinutes(workingHour.breakStartLocal) : null;
    const breakEnd = workingHour.breakEndLocal ? timeToMinutes(workingHour.breakEndLocal) : null;
    const duration = treatment.durationMinutes;
    const now = new Date();

    const slots: { startLocal: string; endLocal: string; startsAt: string; endsAt: string }[] = [];

    for (let m = workStart; m + duration <= workEnd; m += SLOT_STEP_MINUTES) {
      const slotEndMin = m + duration;
      if (breakStart !== null && breakEnd !== null && intervalsOverlap(m, slotEndMin, breakStart, breakEnd)) {
        continue;
      }

      const startLocal = minutesToTime(m);
      const endLocal = minutesToTime(slotEndMin);
      const startsAt = dhakaLocalToUtc(dateStr, startLocal);
      const endsAt = new Date(startsAt.getTime() + duration * 60_000);

      if (startsAt <= now) {
        continue;
      }

      const hasConflict = existing.some(
        (appt) => appt.startsAt < endsAt && appt.endsAt > startsAt,
      );
      if (hasConflict) {
        continue;
      }

      slots.push({
        startLocal,
        endLocal,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
      });
    }

    return {
      date: dateStr,
      timezone: 'Asia/Dhaka',
      dentistId,
      treatment,
      workingHour,
      slots,
    };
  }

  async findByDate(dateStr: string, dentistIdParam: number | undefined, user: AuthUser) {
    this.assertValidDateString(dateStr);

    let scopedDentistId = dentistIdParam;
    if (user.role === UserRole.DENTIST) {
      if (!user.dentistId) {
        throw new ForbiddenException('Dentist profile not linked.');
      }
      if (dentistIdParam !== undefined && dentistIdParam !== user.dentistId) {
        throw new ForbiddenException('You can only view your own schedule.');
      }
      scopedDentistId = user.dentistId;
    }

    const dayStartUtc = dhakaLocalToUtc(dateStr, '00:00');
    const dayEndUtc = new Date(dayStartUtc.getTime() + 24 * 60 * 60 * 1000);

    return this.db.appointment.findMany({
      where: {
        dentistId: scopedDentistId,
        startsAt: { lt: dayEndUtc },
        endsAt: { gt: dayStartUtc },
      },
      include: {
        patient: { select: { id: true, fullName: true, phone: true } },
        dentist: { select: { id: true, displayName: true } },
        treatment: { select: { id: true, name: true, durationMinutes: true } },
      },
      orderBy: { startsAt: 'asc' },
    });
  }

  async create(dto: CreateAppointmentDto) {
    this.assertValidDateString(dto.date);

    try {
      return await this.db.$transaction(async (tx) => {
        const lockedDentists = await tx.$queryRaw<{ id: number; active: boolean }[]>`
          SELECT id, active FROM dentists WHERE id = ${dto.dentistId} FOR UPDATE
        `;
        if (lockedDentists.length === 0 || !lockedDentists[0].active) {
          throw new NotFoundException(`Dentist #${dto.dentistId} not found.`);
        }

        const [patient, treatment] = await Promise.all([
          tx.patient.findUnique({ where: { id: dto.patientId } }),
          tx.treatment.findUnique({ where: { id: dto.treatmentId } }),
        ]);

        if (!patient) {
          throw new NotFoundException(`Patient #${dto.patientId} not found.`);
        }
        if (!treatment) {
          throw new NotFoundException(`Treatment #${dto.treatmentId} not found.`);
        }

        const { startsAt, endsAt } = await this.validateScheduleWindow(
          tx,
          dto.dentistId,
          dto.date,
          dto.startLocal,
          treatment.durationMinutes,
        );

        return await tx.appointment.create({
          data: {
            patientId: dto.patientId,
            dentistId: dto.dentistId,
            treatmentId: dto.treatmentId,
            startsAt,
            endsAt,
            durationMinutesSnapshot: treatment.durationMinutes,
            status: AppointmentStatus.BOOKED,
          },
          include: {
            patient: { select: { id: true, fullName: true, phone: true } },
            dentist: { select: { id: true, displayName: true } },
            treatment: { select: { id: true, name: true, durationMinutes: true } },
          },
        });
      });
    } catch (err) {
      if (this.isPgExclusionViolation(err)) {
        throw new ConflictException({
          code: 'SLOT_CONFLICT',
          message: 'That time was just booked. Choose another free slot.',
        });
      }
      throw err;
    }
  }

  async reschedule(id: number, dto: RescheduleAppointmentDto) {
    this.assertValidDateString(dto.date);

    try {
      return await this.db.$transaction(async (tx) => {
        const existing = await tx.appointment.findUnique({ where: { id } });
        if (!existing) {
          throw new NotFoundException(`Appointment #${id} not found.`);
        }

        await tx.$queryRaw`SELECT id FROM dentists WHERE id = ${existing.dentistId} FOR UPDATE`;

        const current = await tx.appointment.findUnique({ where: { id } });
        if (!current) {
          throw new NotFoundException(`Appointment #${id} not found.`);
        }
        if (current.status !== AppointmentStatus.BOOKED) {
          throw new BadRequestException('Only BOOKED appointments can be rescheduled.');
        }

        const { startsAt, endsAt } = await this.validateScheduleWindow(
          tx,
          current.dentistId,
          dto.date,
          dto.startLocal,
          current.durationMinutesSnapshot,
          current.id,
        );

        return await tx.appointment.update({
          where: { id: current.id },
          data: { startsAt, endsAt },
          include: {
            patient: { select: { id: true, fullName: true, phone: true } },
            dentist: { select: { id: true, displayName: true } },
            treatment: { select: { id: true, name: true, durationMinutes: true } },
          },
        });
      });
    } catch (err) {
      if (this.isPgExclusionViolation(err)) {
        throw new ConflictException({
          code: 'SLOT_CONFLICT',
          message: 'That time was just booked. Choose another free slot.',
        });
      }
      throw err;
    }
  }

  async updateStatus(id: number, dto: UpdateStatusDto, user: AuthUser) {
    const trimmedReason = dto.cancellationReason?.trim() ?? '';
    if (dto.status === AppointmentStatus.CANCELLED && trimmedReason.length === 0) {
      throw new BadRequestException('Cancellation requires a non-empty reason.');
    }

    return this.db.$transaction(async (tx) => {
      const existing = await tx.appointment.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException(`Appointment #${id} not found.`);
      }

      if (user.role === UserRole.DENTIST && existing.dentistId !== user.dentistId) {
        throw new ForbiddenException('You can only update your own appointments.');
      }

      await tx.$queryRaw`SELECT id FROM dentists WHERE id = ${existing.dentistId} FOR UPDATE`;

      const current = await tx.appointment.findUnique({ where: { id } });
      if (!current) {
        throw new NotFoundException(`Appointment #${id} not found.`);
      }

      const allowed = VALID_TRANSITIONS[current.status];
      if (!allowed.includes(dto.status)) {
        throw new BadRequestException(
          `Invalid status transition from ${current.status} to ${dto.status}.`,
        );
      }

      return tx.appointment.update({
        where: { id: current.id },
        data: {
          status: dto.status,
          cancellationReason:
            dto.status === AppointmentStatus.CANCELLED ? trimmedReason : current.cancellationReason,
        },
        include: {
          patient: { select: { id: true, fullName: true, phone: true } },
          dentist: { select: { id: true, displayName: true } },
          treatment: { select: { id: true, name: true, durationMinutes: true } },
        },
      });
    });
  }
}

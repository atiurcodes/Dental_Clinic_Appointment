import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePatientDto } from './dto/create-patient.dto.js';
import { UpdatePatientDto } from './dto/update-patient.dto.js';

@Injectable()
export class PatientsService {
  constructor(private readonly db: PrismaService) {}

  async search(term?: string) {
    const q = term?.trim() ?? '';
    return this.db.patient.findMany({
      where: q
        ? {
            OR: [
              { fullName: { contains: q, mode: 'insensitive' } },
              { phone: { contains: q } },
            ],
          }
        : undefined,
      orderBy: { fullName: 'asc' },
      take: 50,
    });
  }

  async create(dto: CreatePatientDto) {
    return this.db.patient.create({
      data: {
        fullName: dto.fullName.trim(),
        phone: dto.phone.trim(),
        notes: dto.notes?.trim() || null,
      },
    });
  }

  async update(id: number, dto: UpdatePatientDto) {
    const existing = await this.db.patient.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Patient #${id} not found.`);
    }

    return this.db.patient.update({
      where: { id },
      data: {
        fullName: dto.fullName !== undefined ? dto.fullName.trim() : undefined,
        phone: dto.phone !== undefined ? dto.phone.trim() : undefined,
        notes: dto.notes !== undefined ? (dto.notes === null ? null : dto.notes.trim() || null) : undefined,
      },
    });
  }

  async getAppointmentsHistory(id: number) {
    const patient = await this.db.patient.findUnique({ where: { id } });
    if (!patient) {
      throw new NotFoundException(`Patient #${id} not found.`);
    }

    const now = new Date();
    const appointments = await this.db.appointment.findMany({
      where: { patientId: id },
      include: {
        dentist: { select: { id: true, displayName: true } },
        treatment: { select: { id: true, name: true } },
      },
      orderBy: { startsAt: 'desc' },
    });

    const upcoming = appointments
      .filter((a) => a.startsAt >= now && a.status !== 'CANCELLED' && a.status !== 'NO_SHOW')
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

    const past = appointments.filter(
      (a) => a.startsAt < now || a.status === 'CANCELLED' || a.status === 'NO_SHOW',
    );

    return { patient, upcoming, past };
  }
}

import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, UserRole, AppointmentStatus } from '../src/generated/prisma/client.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not set');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

/** Convert Asia/Dhaka (+06:00) date YYYY-MM-DD + HH:mm into a UTC Date */
function dhakaToUtc(dateStr: string, timeStr: string): Date {
  return new Date(`${dateStr}T${timeStr}:00+06:00`);
}

/** Return YYYY-MM-DD in Asia/Dhaka offset by `daysOffset` from today */
function dhakaDateOffset(daysOffset: number): string {
  const now = new Date();
  const dhakaMs = now.getTime() + 6 * 60 * 60 * 1000 + daysOffset * 24 * 60 * 60 * 1000;
  return new Date(dhakaMs).toISOString().slice(0, 10);
}

async function main() {
  console.log('Seeding Noor Dental Studio (synthetic data)...');

  const demoPasswordHash = await bcrypt.hash('DemoPass123!', 10);

  // 1. Treatments (idempotent upsert by name)
  const treatmentsData = [
    { name: 'Cleaning & Scaling', durationMinutes: 30 },
    { name: 'Composite Filling', durationMinutes: 45 },
    { name: 'Comprehensive Oral Exam', durationMinutes: 60 },
    { name: 'Root Canal Therapy', durationMinutes: 90 },
  ];

  const treatments = [];
  for (const t of treatmentsData) {
    const saved = await prisma.treatment.upsert({
      where: { name: t.name },
      update: { durationMinutes: t.durationMinutes },
      create: t,
    });
    treatments.push(saved);
  }

  // 2. Dentists + Users + WorkingHours
  const dentistsData = [
    {
      email: 'dr.ayesha@noordental.test',
      displayName: 'Dr. Ayesha Rahman',
      specialty: 'Endodontics & Restorative',
      // Sun (0) .. Thu (4) + Sat (6); Friday (5) off
      days: [0, 1, 2, 3, 4, 6],
      startLocal: '09:00',
      endLocal: '17:00',
      breakStartLocal: '13:00',
      breakEndLocal: '14:00',
    },
    {
      email: 'dr.tanvir@noordental.test',
      displayName: 'Dr. Tanvir Ahmed',
      specialty: 'General & Preventive',
      days: [0, 1, 2, 3, 4],
      startLocal: '10:00',
      endLocal: '18:00',
      breakStartLocal: '13:30',
      breakEndLocal: '14:30',
    },
    {
      email: 'dr.farhana@noordental.test',
      displayName: 'Dr. Farhana Kabir',
      specialty: 'Prosthodontics',
      days: [1, 2, 3, 4, 6],
      startLocal: '09:30',
      endLocal: '16:30',
      breakStartLocal: '13:00',
      breakEndLocal: '13:45',
    },
  ];

  const dentists = [];
  for (const d of dentistsData) {
    let user = await prisma.user.findUnique({ where: { email: d.email }, include: { dentist: true } });
    let dentist = user?.dentist;

    if (!dentist) {
      dentist = await prisma.dentist.create({
        data: {
          displayName: d.displayName,
          specialty: d.specialty,
          active: true,
        },
      });
    }

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: d.email,
          passwordHash: demoPasswordHash,
          role: UserRole.DENTIST,
          dentistId: dentist.id,
        },
        include: { dentist: true },
      });
    }

    for (const weekday of d.days) {
      await prisma.workingHour.upsert({
        where: {
          dentistId_weekday: { dentistId: dentist.id, weekday },
        },
        update: {
          startLocal: d.startLocal,
          endLocal: d.endLocal,
          breakStartLocal: d.breakStartLocal,
          breakEndLocal: d.breakEndLocal,
        },
        create: {
          dentistId: dentist.id,
          weekday,
          startLocal: d.startLocal,
          endLocal: d.endLocal,
          breakStartLocal: d.breakStartLocal,
          breakEndLocal: d.breakEndLocal,
        },
      });
    }

    dentists.push(dentist);
  }

  // 3. Receptionist User
  await prisma.user.upsert({
    where: { email: 'frontdesk@noordental.test' },
    update: { passwordHash: demoPasswordHash, role: UserRole.RECEPTIONIST },
    create: {
      email: 'frontdesk@noordental.test',
      passwordHash: demoPasswordHash,
      role: UserRole.RECEPTIONIST,
    },
  });

  // 4. Synthetic Patients (only create if table empty so edits aren't overwritten)
  const existingPatientsCount = await prisma.patient.count();
  let patients = await prisma.patient.findMany({ orderBy: { id: 'asc' } });
  if (existingPatientsCount === 0) {
    const patientsData = [
      { fullName: 'Nadia Islam', phone: '01711000101', notes: 'Prefers morning slots' },
      { fullName: 'Rafiqul Hasan', phone: '01812000202', notes: 'Sensitive to cold water' },
      { fullName: 'Tasnim Chowdhury', phone: '01913000303', notes: null },
      { fullName: 'Mahmudul Haque', phone: '01614000404', notes: 'Follow-up for molar filling' },
      { fullName: 'Sabina Yasmin', phone: '01515000505', notes: null },
    ];
    for (const p of patientsData) {
      await prisma.patient.create({ data: p });
    }
    patients = await prisma.patient.findMany({ orderBy: { id: 'asc' } });
  }

  // 5. Sample Appointments (only if table empty)
  const existingApptsCount = await prisma.appointment.count();
  if (existingApptsCount === 0 && dentists.length >= 2 && patients.length >= 4 && treatments.length >= 4) {
    const yesterday = dhakaDateOffset(-1);
    const tomorrow = dhakaDateOffset(1);
    const dayAfter = dhakaDateOffset(2);

    // Past completed appointment
    await prisma.appointment.create({
      data: {
        patientId: patients[0].id,
        dentistId: dentists[0].id,
        treatmentId: treatments[0].id, // 30 min
        startsAt: dhakaToUtc(yesterday, '10:00'),
        endsAt: dhakaToUtc(yesterday, '10:30'),
        durationMinutesSnapshot: treatments[0].durationMinutes,
        status: AppointmentStatus.COMPLETED,
      },
    });

    // Future booked appointments (ensure weekday is a working day; if Friday in Dhaka, shift +1)
    const ensureWorkingDay = (offset: number, allowedDays: number[]) => {
      let cur = offset;
      for (let i = 0; i < 7; i++) {
        const dStr = dhakaDateOffset(cur);
        const wd = new Date(`${dStr}T12:00:00+06:00`).getUTCDay();
        if (allowedDays.includes(wd)) return dStr;
        cur++;
      }
      return dhakaDateOffset(offset);
    };

    const d0Date = ensureWorkingDay(1, dentistsData[0].days);
    const d1Date = ensureWorkingDay(1, dentistsData[1].days);
    const d0Date2 = ensureWorkingDay(2, dentistsData[0].days);

    await prisma.appointment.create({
      data: {
        patientId: patients[1].id,
        dentistId: dentists[0].id,
        treatmentId: treatments[3].id, // 90 min
        startsAt: dhakaToUtc(d0Date, '10:00'),
        endsAt: dhakaToUtc(d0Date, '11:30'),
        durationMinutesSnapshot: treatments[3].durationMinutes,
        status: AppointmentStatus.BOOKED,
      },
    });

    await prisma.appointment.create({
      data: {
        patientId: patients[2].id,
        dentistId: dentists[1].id,
        treatmentId: treatments[1].id, // 45 min
        startsAt: dhakaToUtc(d1Date, '11:00'),
        endsAt: dhakaToUtc(d1Date, '11:45'),
        durationMinutesSnapshot: treatments[1].durationMinutes,
        status: AppointmentStatus.BOOKED,
      },
    });

    await prisma.appointment.create({
      data: {
        patientId: patients[3].id,
        dentistId: dentists[0].id,
        treatmentId: treatments[0].id, // 30 min
        startsAt: dhakaToUtc(d0Date2, '14:30'),
        endsAt: dhakaToUtc(d0Date2, '15:00'),
        durationMinutesSnapshot: treatments[0].durationMinutes,
        status: AppointmentStatus.BOOKED,
      },
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

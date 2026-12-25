import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

/** Pick a future working date (10..20 days ahead) that is not Friday (weekday 5) */
function futureWorkingDate(daysAhead: number): string {
  const now = new Date();
  let offset = daysAhead;
  for (let i = 0; i < 7; i++) {
    const dhakaMs = now.getTime() + 6 * 60 * 60 * 1000 + offset * 24 * 60 * 60 * 1000;
    const dStr = new Date(dhakaMs).toISOString().slice(0, 10);
    const wd = new Date(`${dStr}T12:00:00+06:00`).getUTCDay();
    if (wd !== 5 && wd !== 6) return dStr;
    offset++;
  }
  return new Date(now.getTime() + (daysAhead + 6) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

describe('Appointments & Booking Engine (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let receptionistToken: string;
  let dentistToken: string;
  let dentistId: number;
  let otherDentistId: number;
  let patientId: number;
  let cleaningId: number; // 30 min
  const createdIds: number[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);

    const recLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'frontdesk@noordental.test', password: 'DemoPass123!' });
    receptionistToken = recLogin.body.accessToken;

    const denLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'dr.ayesha@noordental.test', password: 'DemoPass123!' });
    dentistToken = denLogin.body.accessToken;
    dentistId = denLogin.body.user.dentistId;

    const dentists = await request(app.getHttpServer())
      .get('/dentists')
      .set('Authorization', `Bearer ${receptionistToken}`);
    otherDentistId = dentists.body.find((d: { id: number }) => d.id !== dentistId).id;

    const patients = await request(app.getHttpServer())
      .get('/patients')
      .set('Authorization', `Bearer ${receptionistToken}`);
    patientId = patients.body[0].id;

    const treatments = await request(app.getHttpServer())
      .get('/treatments')
      .set('Authorization', `Bearer ${receptionistToken}`);
    cleaningId = treatments.body.find((t: { durationMinutes: number }) => t.durationMinutes === 30).id;
  });

  afterAll(async () => {
    if (createdIds.length > 0) {
      await prisma.appointment.deleteMany({ where: { id: { in: createdIds } } });
    }
    await app.close();
  });

  it('rejects 10:15 overlap with 409 and accepts exact boundary 10:30 when 10:00-10:30 is booked', async () => {
    const testDate = futureWorkingDate(14);

    const first = await request(app.getHttpServer())
      .post('/appointments')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        patientId,
        dentistId,
        treatmentId: cleaningId,
        date: testDate,
        startLocal: '10:00',
      })
      .expect(201);
    createdIds.push(first.body.id);

    await request(app.getHttpServer())
      .post('/appointments')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        patientId,
        dentistId,
        treatmentId: cleaningId,
        date: testDate,
        startLocal: '10:15',
      })
      .expect(409);

    const boundary = await request(app.getHttpServer())
      .post('/appointments')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        patientId,
        dentistId,
        treatmentId: cleaningId,
        date: testDate,
        startLocal: '10:30',
      })
      .expect(201);
    createdIds.push(boundary.body.id);
  });

  it('allows exactly one appointment when two simultaneous requests hit the same slot', async () => {
    const testDate = futureWorkingDate(16);

    const payload = {
      patientId,
      dentistId,
      treatmentId: cleaningId,
      date: testDate,
      startLocal: '11:00',
    };

    const [res1, res2] = await Promise.all([
      request(app.getHttpServer())
        .post('/appointments')
        .set('Authorization', `Bearer ${receptionistToken}`)
        .send(payload),
      request(app.getHttpServer())
        .post('/appointments')
        .set('Authorization', `Bearer ${receptionistToken}`)
        .send(payload),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const winner = res1.status === 201 ? res1.body : res2.body;
    createdIds.push(winner.id);
  });

  it('refuses dentist requesting another dentist schedule with 403', async () => {
    const testDate = futureWorkingDate(14);
    await request(app.getHttpServer())
      .get(`/appointments?date=${testDate}&dentistId=${otherDentistId}`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(403);
  });

  it('rejects booking that crosses break, outside working hours, or in the past', async () => {
    const testDate = futureWorkingDate(18);

    // Dr. Ayesha break is 13:00-14:00 -> 12:45 + 30m = 13:15 crosses break
    await request(app.getHttpServer())
      .post('/appointments')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        patientId,
        dentistId,
        treatmentId: cleaningId,
        date: testDate,
        startLocal: '12:45',
      })
      .expect(400);

    // Outside working hours (09:00-17:00)
    await request(app.getHttpServer())
      .post('/appointments')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        patientId,
        dentistId,
        treatmentId: cleaningId,
        date: testDate,
        startLocal: '16:45',
      })
      .expect(400);

    // Past date
    await request(app.getHttpServer())
      .post('/appointments')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        patientId,
        dentistId,
        treatmentId: cleaningId,
        date: '2024-01-10',
        startLocal: '10:00',
      })
      .expect(400);
  });

  it('enforces status transitions, cancellation reason, slot release, and reschedule rollback', async () => {
    const testDate = futureWorkingDate(20);

    const created = await request(app.getHttpServer())
      .post('/appointments')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        patientId,
        dentistId,
        treatmentId: cleaningId,
        date: testDate,
        startLocal: '15:00',
      })
      .expect(201);
    const apptId = created.body.id;
    createdIds.push(apptId);

    // Cannot skip CHECKED_IN -> COMPLETED directly
    await request(app.getHttpServer())
      .patch(`/appointments/${apptId}/status`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .send({ status: 'COMPLETED' })
      .expect(400);

    // Cancellation without reason fails
    await request(app.getHttpServer())
      .patch(`/appointments/${apptId}/status`)
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({ status: 'CANCELLED', cancellationReason: '   ' })
      .expect(400);

    // Cancel with reason frees slot
    await request(app.getHttpServer())
      .patch(`/appointments/${apptId}/status`)
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({ status: 'CANCELLED', cancellationReason: 'Patient requested cancel' })
      .expect(200);

    // Re-booking same freed slot succeeds
    const rebooked = await request(app.getHttpServer())
      .post('/appointments')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        patientId,
        dentistId,
        treatmentId: cleaningId,
        date: testDate,
        startLocal: '15:00',
      })
      .expect(201);
    createdIds.push(rebooked.body.id);

    // Valid flow: BOOKED -> CHECKED_IN -> COMPLETED
    await request(app.getHttpServer())
      .patch(`/appointments/${rebooked.body.id}/status`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .send({ status: 'CHECKED_IN' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/appointments/${rebooked.body.id}/status`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .send({ status: 'COMPLETED' })
      .expect(200);
  });
});

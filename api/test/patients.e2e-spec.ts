import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

describe('Patients (e2e)', () => {
  let app: INestApplication<App>;
  let receptionistToken: string;
  let dentistToken: string;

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

    const recLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'frontdesk@noordental.test', password: 'DemoPass123!' });
    receptionistToken = recLogin.body.accessToken;

    const denLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'dr.ayesha@noordental.test', password: 'DemoPass123!' });
    dentistToken = denLogin.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('denies dentist access to /patients with 403', async () => {
    await request(app.getHttpServer())
      .get('/patients')
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(403);
  });

  it('allows receptionist to search patients by name or phone', async () => {
    const byName = await request(app.getHttpServer())
      .get('/patients?search=nadia')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .expect(200);
    expect(byName.body.length).toBeGreaterThanOrEqual(1);
    expect(byName.body[0].fullName).toContain('Nadia');

    const byPhone = await request(app.getHttpServer())
      .get('/patients?search=01711000101')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .expect(200);
    expect(byPhone.body.length).toBe(1);
  });

  it('returns past and upcoming appointments for a patient', async () => {
    const list = await request(app.getHttpServer())
      .get('/patients?search=nadia')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .expect(200);
    const patientId = list.body[0].id;

    const history = await request(app.getHttpServer())
      .get(`/patients/${patientId}/appointments`)
      .set('Authorization', `Bearer ${receptionistToken}`)
      .expect(200);

    expect(history.body.patient.id).toBe(patientId);
    expect(Array.isArray(history.body.past)).toBe(true);
    expect(Array.isArray(history.body.upcoming)).toBe(true);
  });
});

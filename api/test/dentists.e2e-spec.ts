import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

describe('Treatments & Dentists (e2e)', () => {
  let app: INestApplication<App>;
  let receptionistToken: string;
  let dentistToken: string;
  let ownDentistId: number;
  let otherDentistId: number;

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
    ownDentistId = denLogin.body.user.dentistId;

    const allDentists = await request(app.getHttpServer())
      .get('/dentists')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .expect(200);
    const other = allDentists.body.find((d: { id: number }) => d.id !== ownDentistId);
    otherDentistId = other.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns seeded treatments ordered by duration', async () => {
    const res = await request(app.getHttpServer())
      .get('/treatments')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .expect(200);
    expect(res.body.length).toBeGreaterThanOrEqual(4);
    expect(res.body[0].durationMinutes).toBeLessThanOrEqual(res.body[1].durationMinutes);
  });

  it('scopes GET /dentists to own profile for dentist and all for receptionist', async () => {
    const recRes = await request(app.getHttpServer())
      .get('/dentists')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .expect(200);
    expect(recRes.body.length).toBeGreaterThanOrEqual(3);

    const denRes = await request(app.getHttpServer())
      .get('/dentists')
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(200);
    expect(denRes.body.length).toBe(1);
    expect(denRes.body[0].id).toBe(ownDentistId);
  });

  it('forbids dentist from reading another dentist working hours (403)', async () => {
    await request(app.getHttpServer())
      .get(`/dentists/${otherDentistId}/working-hours`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(403);
  });

  it('forbids dentist from editing working hours (403)', async () => {
    await request(app.getHttpServer())
      .patch(`/dentists/${ownDentistId}/working-hours`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .send({ days: [] })
      .expect(403);
  });

  it('rejects working hours update if it conflicts with future appointments (409)', async () => {
    // Dr. Ayesha has future seeded appointments; removing all working days must 409
    await request(app.getHttpServer())
      .patch(`/dentists/${ownDentistId}/working-hours`)
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({ days: [] })
      .expect(409);
  });
});

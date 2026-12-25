import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated GET /auth/me with 401', async () => {
    await request(app.getHttpServer()).get('/auth/me').expect(401);
  });

  it('rejects invalid credentials with 401', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'frontdesk@noordental.test', password: 'WrongPassword!' })
      .expect(401);
  });

  it('rejects unknown fields on login DTO with 400', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'frontdesk@noordental.test', password: 'DemoPass123!', role: 'ADMIN' })
      .expect(400);
  });

  it('logs in receptionist and returns profile via /auth/me', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'frontdesk@noordental.test', password: 'DemoPass123!' })
      .expect(200);

    expect(loginRes.body.accessToken).toBeDefined();
    expect(loginRes.body.user.role).toBe('RECEPTIONIST');
    expect(loginRes.body.user.passwordHash).toBeUndefined();

    const meRes = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .expect(200);

    expect(meRes.body.user.email).toBe('frontdesk@noordental.test');
    expect(meRes.body.user.role).toBe('RECEPTIONIST');
  });

  it('logs in dentist with linked dentistId', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'dr.ayesha@noordental.test', password: 'DemoPass123!' })
      .expect(200);

    expect(loginRes.body.user.role).toBe('DENTIST');
    expect(typeof loginRes.body.user.dentistId).toBe('number');
  });
});

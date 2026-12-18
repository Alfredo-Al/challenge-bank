import { jest } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PaymentsController } from '../payments/payments.controller.js';
import { PaymentsService } from '../payments/payments.service.js';
import { HttpExceptionFilter } from './http-exception.filter.js';
import { RATE_LIMIT } from './rate-limit.js';

describe('payment rate limit', () => {
  let app: INestApplication<App>;
  let now: number;
  const service = { process: jest.fn(async () => ({ ok: true, value: { saleStatus: 'APPROVED' } })), getAcceptance: jest.fn(async () => ({})) };

  beforeEach(async () => {
    now = Date.UTC(2026, 0, 1);
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    service.process.mockClear();
    const module = await Test.createTestingModule({ controllers: [PaymentsController], providers: [{ provide: PaymentsService, useValue: service }] }).compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });
  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  const pay = () => request(app.getHttpServer()).post('/api/v1/payments/process').send({});
  const useUpTheLimit = async () => {
    for (let attempt = 0; attempt < RATE_LIMIT.limit; attempt += 1) await pay().expect(201);
  };

  it(`answers 429 once a client exceeds ${RATE_LIMIT.limit} payment attempts per window, without charging`, async () => {
    await useUpTheLimit();

    const blocked = await pay().expect(429);

    expect(blocked.body).toMatchObject({ statusCode: 429, message: 'Too many attempts, please wait a minute and try again' });
    expect(blocked.headers['retry-after']).toBe(String(RATE_LIMIT.windowMs / 1000));
    expect(service.process).toHaveBeenCalledTimes(RATE_LIMIT.limit);
  });

  it('lets the client pay again once the window has passed', async () => {
    await useUpTheLimit();
    await pay().expect(429);

    now += RATE_LIMIT.windowMs;

    await pay().expect(201);
  });

  it('does not limit read-only endpoints', async () => {
    for (let attempt = 0; attempt <= RATE_LIMIT.limit; attempt += 1) await request(app.getHttpServer()).get('/api/v1/payments/acceptance').expect(200);
  });
});

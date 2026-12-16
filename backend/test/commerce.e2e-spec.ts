import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { PAYMENT_GATEWAY } from '../src/payments/application/payment-gateway.port.js';

describe('Commerce flow (e2e)', () => {
  let app: INestApplication<App>;
  let productId: string;
  let initialStock: number;

  beforeAll(async () => {
    const testGateway = {
      process: async (request: { outcome?: 'APPROVED' | 'DECLINED' | 'PENDING' | 'ERROR'; idempotencyKey: string }) => ({ status: request.outcome ?? 'PENDING', provider: 'TEST', providerReference: `test_${request.idempotencyKey}`, failureReason: null }),
      getStatus: async (providerReference: string) => ({ status: 'PENDING' as const, provider: 'TEST', providerReference, failureReason: null }),
      getAcceptance: async () => ({ acceptanceToken: 'test_acceptance', personalDataAuthToken: 'test_personal_data' }),
    };
    const module = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(PAYMENT_GATEWAY).useValue(testGateway).compile();
    app = module.createNestApplication();
    await app.init();
    const products = await request(app.getHttpServer()).get('/api/v1/products').expect(200);
    expect(products.body.length).toBeGreaterThan(0);
    productId = products.body[0].id;
    await app.get(DataSource).query('UPDATE products SET stock_available = 100, stock_reserved = 0 WHERE id = $1', [productId]);
    initialStock = 100;
  });

  it('creates a customer and reserves stock for a sale', async () => {
    const suffix = Date.now();
    const customer = await request(app.getHttpServer()).post('/api/v1/customers').send({ name: 'E2E Customer', email: `e2e-${suffix}@example.com`, phone: '3000000000' }).expect(201);
    const sale = await request(app.getHttpServer()).post('/api/v1/sales').send({ customerId: customer.body.id, productId, quantity: 1, idempotencyKey: `e2e-${suffix}`, recipientName: 'E2E Customer', recipientPhone: '3000000000', address: 'Calle E2E 1', city: 'Bogota' }).expect(201);
    expect(sale.body).toMatchObject({ status: 'PENDING', quantity: 1, subtotalCop: 89900 });
    const product = await request(app.getHttpServer()).get(`/api/v1/products/${productId}`).expect(200);
    expect(product.body.stockAvailable).toBe(initialStock - 1);
  });

  it('does not create a second sale for the same idempotency key', async () => {
    const suffix = Date.now();
    const customer = await request(app.getHttpServer()).post('/api/v1/customers').send({ name: 'Idempotent Customer', email: `idempotent-${suffix}@example.com`, phone: '3000000001' }).expect(201);
    const input = { customerId: customer.body.id, productId, quantity: 1, idempotencyKey: `idempotent-${suffix}`, recipientName: 'Idempotent Customer', recipientPhone: '3000000001', address: 'Calle Idempotent 1', city: 'Bogota' };
    const first = await request(app.getHttpServer()).post('/api/v1/sales').send(input).expect(201);
    const second = await request(app.getHttpServer()).post('/api/v1/sales').send(input).expect(201);
    expect(second.body.id).toBe(first.body.saleId);
  });

  it('releases stock when a payment is declined', async () => {
    const suffix = Date.now();
    const customer = await request(app.getHttpServer()).post('/api/v1/customers').send({ name: 'Declined Customer', email: `declined-${suffix}@example.com`, phone: '3000000002' }).expect(201);
    const sale = await request(app.getHttpServer()).post('/api/v1/sales').send({ customerId: customer.body.id, productId, quantity: 1, idempotencyKey: `declined-${suffix}`, recipientName: 'Declined Customer', recipientPhone: '3000000002', address: 'Calle Declined 1', city: 'Bogota' }).expect(201);
    await request(app.getHttpServer()).post('/api/v1/payments/process').send({ saleId: sale.body.saleId, outcome: 'DECLINED' }).expect(201);
    const status = await request(app.getHttpServer()).get(`/api/v1/sales/${sale.body.saleId}/status`).expect(200);
    expect(status.body).toMatchObject({ status: 'DECLINED', paymentStatus: 'DECLINED', reservationStatus: 'RELEASED' });
  });

  it('prevents overselling when two checkouts race for the last unit', async () => {
    const dataSource = app.get(DataSource);
    await dataSource.query('UPDATE products SET stock_available = 1, stock_reserved = 0 WHERE id = $1', [productId]);
    const suffix = Date.now();
    const customers = await Promise.all([1, 2].map((index) => request(app.getHttpServer()).post('/api/v1/customers').send({ name: `Race Customer ${index}`, email: `race-${suffix}-${index}@example.com`, phone: `30000000${index}` }).expect(201)));
    const create = (customerId: string, index: number) => request(app.getHttpServer()).post('/api/v1/sales').send({ customerId, productId, quantity: 1, idempotencyKey: `race-${suffix}-${index}`, recipientName: `Race Customer ${index}`, recipientPhone: `30000000${index}`, address: 'Calle Race 1', city: 'Bogota' });
    const results = await Promise.all([create(customers[0].body.id, 1), create(customers[1].body.id, 2)]);
    expect(results.filter((result) => result.status === 201)).toHaveLength(1);
    expect(results.filter((result) => result.status === 409)).toHaveLength(1);
    const winner = results.find((result) => result.status === 201);
    if (winner) await request(app.getHttpServer()).post('/api/v1/payments/process').send({ saleId: winner.body.saleId, outcome: 'DECLINED' }).expect(201);
    await dataSource.query('UPDATE products SET stock_available = $1, stock_reserved = 0 WHERE id = $2', [initialStock, productId]);
  });

  afterAll(async () => { await app.close(); });
});

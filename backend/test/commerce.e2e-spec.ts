import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { PAYMENT_GATEWAY, type PaymentGateway, type PaymentOutcome } from '../src/payments/application/payment-gateway.port.js';

// The sandbox decides the outcome from the card; here the test card token names it (e.g. tok_DECLINED).
const pay = (saleId: string, outcome: PaymentOutcome) => ({ saleId, providerCardToken: `tok_${outcome}`, acceptanceToken: 'test_acceptance', personalDataAuthToken: 'test_personal_data' });

describe('Commerce flow (e2e)', () => {
  let app: INestApplication<App>;
  let productId: string;
  let initialStock: number;
  let gatewayCalls = 0;

  beforeAll(async () => {
    const testGateway: PaymentGateway = {
      process: async (payment) => {
        gatewayCalls += 1;
        return { status: payment.providerCardToken.replace('tok_', '') as PaymentOutcome, providerReference: `test_${payment.reference}`, failureReason: null };
      },
      getStatus: async (providerReference) => ({ status: 'PENDING', providerReference, failureReason: null }),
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
    expect(second.body).toEqual(first.body);
  });

  it('releases stock when a payment is declined', async () => {
    const suffix = Date.now();
    const customer = await request(app.getHttpServer()).post('/api/v1/customers').send({ name: 'Declined Customer', email: `declined-${suffix}@example.com`, phone: '3000000002' }).expect(201);
    const sale = await request(app.getHttpServer()).post('/api/v1/sales').send({ customerId: customer.body.id, productId, quantity: 1, idempotencyKey: `declined-${suffix}`, recipientName: 'Declined Customer', recipientPhone: '3000000002', address: 'Calle Declined 1', city: 'Bogota' }).expect(201);
    await request(app.getHttpServer()).post('/api/v1/payments/process').send(pay(sale.body.saleId, 'DECLINED')).expect(201);
    const status = await request(app.getHttpServer()).get(`/api/v1/sales/${sale.body.saleId}/status`).expect(200);
    expect(status.body).toMatchObject({ status: 'DECLINED', paymentStatus: 'DECLINED', reservationStatus: 'RELEASED' });
  });

  it('charges once and confirms the stock when the customer pays twice (double click)', async () => {
    const suffix = Date.now();
    const customer = await request(app.getHttpServer()).post('/api/v1/customers').send({ name: 'Double Click', email: `double-${suffix}@example.com`, phone: '3000000003' }).expect(201);
    const sale = await request(app.getHttpServer()).post('/api/v1/sales').send({ customerId: customer.body.id, productId, quantity: 1, idempotencyKey: `double-${suffix}`, recipientName: 'Double Click', recipientPhone: '3000000003', address: 'Calle Double 1', city: 'Bogota' }).expect(201);
    const callsBefore = gatewayCalls;

    const [first, second] = await Promise.all([1, 2].map(() => request(app.getHttpServer()).post('/api/v1/payments/process').send(pay(sale.body.saleId, 'APPROVED'))));

    expect([first.status, second.status]).toEqual([201, 201]);
    expect(gatewayCalls - callsBefore).toBe(1);
    const status = await request(app.getHttpServer()).get(`/api/v1/sales/${sale.body.saleId}/status`).expect(200);
    expect(status.body).toMatchObject({ status: 'APPROVED', paymentStatus: 'APPROVED', reservationStatus: 'CONFIRMED' });
    const delivery = await request(app.getHttpServer()).get(`/api/v1/deliveries/${sale.body.saleId}`).expect(200);
    expect(delivery.body).toMatchObject({ status: 'READY', city: 'Bogota' });
  });

  it('refuses to charge once the stock reservation has expired', async () => {
    const suffix = Date.now();
    const customer = await request(app.getHttpServer()).post('/api/v1/customers').send({ name: 'Late Payer', email: `late-${suffix}@example.com`, phone: '3000000004' }).expect(201);
    const sale = await request(app.getHttpServer()).post('/api/v1/sales').send({ customerId: customer.body.id, productId, quantity: 1, idempotencyKey: `late-${suffix}`, recipientName: 'Late Payer', recipientPhone: '3000000004', address: 'Calle Late 1', city: 'Bogota' }).expect(201);
    await app.get(DataSource).query(`UPDATE inventory_reservations SET expires_at = now() - interval '1 minute' WHERE sale_id = $1`, [sale.body.saleId]);
    const callsBefore = gatewayCalls;

    await request(app.getHttpServer()).post('/api/v1/payments/process').send(pay(sale.body.saleId, 'APPROVED')).expect(409);
    expect(gatewayCalls).toBe(callsBefore);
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
    if (winner) await request(app.getHttpServer()).post('/api/v1/payments/process').send(pay(winner.body.saleId, 'DECLINED')).expect(201);
    await dataSource.query('UPDATE products SET stock_available = $1, stock_reserved = 0 WHERE id = $2', [initialStock, productId]);
  });

  afterAll(async () => { await app.close(); });
});

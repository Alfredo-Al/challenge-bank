import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import {
  Customer,
  Delivery,
  DeliveryStatus,
  InventoryReservation,
  PaymentStatus,
  PaymentTransaction,
  Product,
  ReservationStatus,
  Sale,
  SaleStatus,
} from '../database/entities/index.js';
import type { PaymentGateway, PaymentResult } from './application/payment-gateway.port.js';
import { PaymentsService } from './payments.service.js';

const SALE_ID = '00000000-0000-4000-8000-000000000001';
const input = { saleId: SALE_ID, providerCardToken: 'tok_test', acceptanceToken: 'acc', personalDataAuthToken: 'pda' };

interface Overrides {
  payment?: Partial<PaymentTransaction> | null;
  reservation?: Partial<InventoryReservation> | null;
  product?: Partial<Product> | null;
}

function setup(overrides: Overrides = {}) {
  const payment = overrides.payment === null ? null : Object.assign(new PaymentTransaction(), { id: 'pay-1', saleId: SALE_ID, status: PaymentStatus.PENDING, amountCop: '50000', idempotencyKey: 'ref-1', providerReference: null, submittedAt: null, ...overrides.payment });
  const sale = Object.assign(new Sale(), { id: SALE_ID, customerId: 'cust-1', status: SaleStatus.PENDING });
  const customer = Object.assign(new Customer(), { id: 'cust-1', email: 'ana@example.com' });
  const reservation = overrides.reservation === null ? null : Object.assign(new InventoryReservation(), { id: 'res-1', saleId: SALE_ID, productId: 'prod-1', quantity: 2, status: ReservationStatus.ACTIVE, expiresAt: new Date(Date.now() + 60_000), ...overrides.reservation });
  const product = overrides.product === null ? null : Object.assign(new Product(), { id: 'prod-1', stockAvailable: 8, stockReserved: 2, ...overrides.product });

  const rows = new Map<unknown, unknown>([
    [PaymentTransaction, payment],
    [Sale, sale],
    [InventoryReservation, reservation],
    [Product, product],
  ]);
  const manager = {
    findOne: jest.fn(async (entity: unknown) => rows.get(entity) ?? null),
    findOneOrFail: jest.fn(async () => customer),
    save: jest.fn(async (entity: unknown) => entity),
    update: jest.fn(async () => undefined),
  };
  const repository = {
    find: jest.fn(async () => (payment ? [payment] : [])),
    update: jest.fn(async () => ({ affected: 1 })),
  };
  const dataSource = {
    transaction: (work: (m: typeof manager) => Promise<unknown>) => work(manager),
    getRepository: () => repository,
  } as unknown as DataSource;
  const gateway = {
    process: jest.fn<PaymentGateway['process']>(),
    getStatus: jest.fn<PaymentGateway['getStatus']>(),
    getAcceptance: jest.fn<PaymentGateway['getAcceptance']>(),
  };
  return { service: new PaymentsService(dataSource, gateway), gateway, manager, repository, rows, payment, sale, reservation, product };
}

const providerResult = (status: PaymentResult['status']): PaymentResult => ({
  status,
  providerReference: 'prov-1',
  failureReason: status === 'APPROVED' || status === 'PENDING' ? null : 'Rejected',
});

let warnLog: jest.SpiedFunction<Logger['warn']>;
beforeEach(() => {
  warnLog = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('PaymentsService.process', () => {
  it('charges the reserved total once, then confirms the reservation and readies the delivery', async () => {
    const ctx = setup();
    ctx.gateway.process.mockResolvedValue(providerResult('APPROVED'));

    const result = await ctx.service.process(input);

    expect(result).toEqual({ ok: true, value: { saleId: SALE_ID, saleStatus: SaleStatus.APPROVED, paymentStatus: PaymentStatus.APPROVED, providerReference: 'prov-1' } });
    expect(ctx.gateway.process).toHaveBeenCalledWith({ amountCop: 50000, reference: 'ref-1', customerEmail: 'ana@example.com', providerCardToken: 'tok_test', acceptanceToken: 'acc', personalDataAuthToken: 'pda' });
    expect(ctx.payment?.submittedAt).toBeInstanceOf(Date);
    expect(ctx.product).toMatchObject({ stockAvailable: 8, stockReserved: 0 });
    expect(ctx.reservation?.status).toBe(ReservationStatus.CONFIRMED);
    expect(ctx.manager.update).toHaveBeenCalledWith(Delivery, { saleId: SALE_ID }, { status: DeliveryStatus.READY });
  });

  it('returns the reserved stock when the payment is declined', async () => {
    const ctx = setup();
    ctx.gateway.process.mockResolvedValue(providerResult('DECLINED'));

    const result = await ctx.service.process(input);

    expect(result.ok && result.value.saleStatus).toBe(SaleStatus.DECLINED);
    expect(ctx.product).toMatchObject({ stockAvailable: 10, stockReserved: 0 });
    expect(ctx.reservation?.status).toBe(ReservationStatus.RELEASED);
    expect(ctx.payment?.failureReason).toBe('Rejected');
  });

  it('cancels the sale and returns the stock when the provider reports an error', async () => {
    const ctx = setup();
    ctx.gateway.process.mockResolvedValue(providerResult('ERROR'));

    const result = await ctx.service.process(input);

    expect(result.ok && result.value).toMatchObject({ saleStatus: SaleStatus.CANCELLED, paymentStatus: PaymentStatus.ERROR });
    expect(ctx.product).toMatchObject({ stockAvailable: 10, stockReserved: 0 });
  });

  it('keeps the stock reserved and stores the provider id while the result is pending', async () => {
    const ctx = setup();
    ctx.gateway.process.mockResolvedValue(providerResult('PENDING'));

    const result = await ctx.service.process(input);

    expect(result.ok && result.value).toMatchObject({ paymentStatus: PaymentStatus.PENDING, providerReference: 'prov-1' });
    expect(ctx.product).toMatchObject({ stockAvailable: 8, stockReserved: 2 });
    expect(ctx.reservation?.status).toBe(ReservationStatus.ACTIVE);
  });

  it('does not charge again when the payment was already sent (double click)', async () => {
    const ctx = setup({ payment: { submittedAt: new Date(), providerReference: 'prov-1' } });

    const result = await ctx.service.process(input);

    expect(result).toEqual({ ok: true, value: { saleId: SALE_ID, saleStatus: SaleStatus.PENDING, paymentStatus: PaymentStatus.PENDING, providerReference: 'prov-1' } });
    expect(ctx.gateway.process).not.toHaveBeenCalled();
  });

  it('returns the final status without charging when the payment was already settled', async () => {
    const ctx = setup({ payment: { status: PaymentStatus.APPROVED, providerReference: 'prov-1' } });

    const result = await ctx.service.process(input);

    expect(result.ok && result.value.paymentStatus).toBe(PaymentStatus.APPROVED);
    expect(ctx.gateway.process).not.toHaveBeenCalled();
  });

  it.each([
    ['has expired', { reservation: { expiresAt: new Date(Date.now() - 1000) } }],
    ['was already released', { reservation: null }],
  ])('refuses to charge when the stock reservation %s', async (_case, overrides) => {
    const ctx = setup(overrides);

    expect(await ctx.service.process(input)).toEqual({ ok: false, error: 'RESERVATION_NOT_ACTIVE' });
    expect(ctx.gateway.process).not.toHaveBeenCalled();
    expect(ctx.payment?.submittedAt).toBeNull();
  });

  it('fails when the sale has no payment', async () => {
    const ctx = setup({ payment: null });
    expect(await ctx.service.process(input)).toEqual({ ok: false, error: 'PENDING_PAYMENT_NOT_FOUND' });
  });

  it('reports the gateway as unavailable and frees the payment for a retry, leaving stock untouched', async () => {
    const ctx = setup();
    ctx.gateway.process.mockRejectedValue(new Error('timeout'));

    expect(await ctx.service.process(input)).toEqual({ ok: false, error: 'GATEWAY_UNAVAILABLE' });
    expect(ctx.repository.update).toHaveBeenCalledWith(expect.objectContaining({ id: 'pay-1', status: PaymentStatus.PENDING }), { submittedAt: null });
    expect(ctx.product).toMatchObject({ stockAvailable: 8, stockReserved: 2 });
  });

  it('does not settle twice when the poller settled the payment while the provider answered', async () => {
    const ctx = setup();
    ctx.gateway.process.mockImplementation(async () => {
      if (ctx.payment) ctx.payment.status = PaymentStatus.APPROVED;
      return providerResult('DECLINED');
    });

    const result = await ctx.service.process(input);

    expect(result.ok && result.value.paymentStatus).toBe(PaymentStatus.APPROVED);
    expect(ctx.product).toMatchObject({ stockAvailable: 8, stockReserved: 2 });
  });

  it('throws so the transaction rolls back when the reservation vanished after the payment was sent', async () => {
    const ctx = setup();
    ctx.gateway.process.mockImplementation(async () => {
      ctx.rows.set(InventoryReservation, null);
      return providerResult('APPROVED');
    });

    await expect(ctx.service.process(input)).rejects.toThrow('Reserved stock is inconsistent');
  });

  it('throws so the transaction rolls back when reserved stock is inconsistent', async () => {
    const ctx = setup({ product: { stockReserved: 1 } });
    ctx.gateway.process.mockResolvedValue(providerResult('APPROVED'));

    await expect(ctx.service.process(input)).rejects.toThrow('Reserved stock is inconsistent');
  });
});

describe('PaymentsService.pollPendingPayments', () => {
  it('settles payments whose provider status became final', async () => {
    const ctx = setup({ payment: { submittedAt: new Date(), providerReference: 'prov-1' } });
    ctx.gateway.getStatus.mockResolvedValue(providerResult('APPROVED'));

    await ctx.service.pollPendingPayments();

    expect(ctx.gateway.getStatus).toHaveBeenCalledWith('prov-1');
    expect(ctx.sale.status).toBe(SaleStatus.APPROVED);
  });

  it('skips payments that are still pending or were never sent', async () => {
    const stillPending = setup({ payment: { providerReference: 'prov-1' } });
    stillPending.gateway.getStatus.mockResolvedValue(providerResult('PENDING'));
    await stillPending.service.pollPendingPayments();
    expect(stillPending.manager.save).not.toHaveBeenCalled();

    const notSent = setup();
    await notSent.service.pollPendingPayments();
    expect(notSent.gateway.getStatus).not.toHaveBeenCalled();
  });

  it('keeps polling after a provider failure or a payment that cannot be settled', async () => {
    const failing = setup({ payment: { providerReference: 'prov-1' } });
    failing.gateway.getStatus.mockRejectedValue(new Error('503'));
    await expect(failing.service.pollPendingPayments()).resolves.toBeUndefined();

    const orphan = setup({ payment: { providerReference: 'prov-1' }, reservation: null });
    orphan.gateway.getStatus.mockResolvedValue(providerResult('DECLINED'));
    await expect(orphan.service.pollPendingPayments()).resolves.toBeUndefined();
    expect(warnLog).toHaveBeenCalledTimes(2);
  });

  it('logs a payment that the poller found but could not settle', async () => {
    const ctx = setup({ payment: { providerReference: 'prov-1' } });
    ctx.gateway.getStatus.mockResolvedValue(providerResult('APPROVED'));
    ctx.manager.findOne.mockImplementation(async (entity: unknown) => (entity === PaymentTransaction ? null : ctx.rows.get(entity) ?? null));

    await ctx.service.pollPendingPayments();

    expect(warnLog).toHaveBeenCalledWith(expect.stringContaining('PENDING_PAYMENT_NOT_FOUND'));
  });
});

describe('PaymentsService.getAcceptance', () => {
  it('returns the acceptance tokens from the gateway', async () => {
    const { service, gateway } = setup();
    gateway.getAcceptance.mockResolvedValue({ acceptanceToken: 'acc', personalDataAuthToken: 'pda' });
    await expect(service.getAcceptance()).resolves.toEqual({ acceptanceToken: 'acc', personalDataAuthToken: 'pda' });
  });
});

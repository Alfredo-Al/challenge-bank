import { jest } from '@jest/globals';
import type { DataSource } from 'typeorm';
import {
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

function setup(overrides: { payment?: Partial<PaymentTransaction> | null; reservation?: Partial<InventoryReservation> | null; product?: Partial<Product> | null } = {}) {
  const payment = overrides.payment === null ? null : Object.assign(new PaymentTransaction(), { id: 'pay-1', saleId: SALE_ID, status: PaymentStatus.PENDING, amountCop: '50000', idempotencyKey: 'ref-1', providerReference: 'prov-1', ...overrides.payment });
  const sale = Object.assign(new Sale(), { id: SALE_ID, status: SaleStatus.PENDING });
  const reservation = overrides.reservation === null ? null : Object.assign(new InventoryReservation(), { id: 'res-1', saleId: SALE_ID, productId: 'prod-1', quantity: 2, status: ReservationStatus.ACTIVE, ...overrides.reservation });
  const product = overrides.product === null ? null : Object.assign(new Product(), { id: 'prod-1', stockAvailable: 8, stockReserved: 2, ...overrides.product });

  const rows = new Map<unknown, unknown>([
    [PaymentTransaction, payment],
    [Sale, sale],
    [InventoryReservation, reservation],
    [Product, product],
  ]);
  const manager = {
    findOne: jest.fn(async (entity: unknown) => rows.get(entity) ?? null),
    save: jest.fn(async (entity: unknown) => entity),
    update: jest.fn(async () => undefined),
  };
  const repository = {
    findOne: jest.fn(async () => (payment?.status === PaymentStatus.PENDING ? payment : null)),
    find: jest.fn(async () => (payment ? [payment] : [])),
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
  return { service: new PaymentsService(dataSource, gateway), gateway, manager, payment, sale, reservation, product };
}

const providerResult = (status: PaymentResult['status']): PaymentResult => ({
  status,
  provider: 'EXTERNAL',
  providerReference: 'prov-1',
  failureReason: status === 'APPROVED' || status === 'PENDING' ? null : 'Rejected',
});

describe('PaymentsService.process', () => {
  it('confirms the reservation and marks the delivery ready when the payment is approved', async () => {
    const ctx = setup();
    ctx.gateway.process.mockResolvedValue(providerResult('APPROVED'));

    const result = await ctx.service.process({ saleId: SALE_ID });

    expect(result).toEqual({ ok: true, value: { saleId: SALE_ID, saleStatus: SaleStatus.APPROVED, paymentStatus: PaymentStatus.APPROVED, providerReference: 'prov-1' } });
    expect(ctx.product).toMatchObject({ stockAvailable: 8, stockReserved: 0 });
    expect(ctx.reservation?.status).toBe(ReservationStatus.CONFIRMED);
    expect(ctx.manager.update).toHaveBeenCalledWith(Delivery, { saleId: SALE_ID }, { status: DeliveryStatus.READY });
  });

  it('returns the reserved stock when the payment is declined', async () => {
    const ctx = setup();
    ctx.gateway.process.mockResolvedValue(providerResult('DECLINED'));

    const result = await ctx.service.process({ saleId: SALE_ID });

    expect(result.ok && result.value.saleStatus).toBe(SaleStatus.DECLINED);
    expect(ctx.product).toMatchObject({ stockAvailable: 10, stockReserved: 0 });
    expect(ctx.reservation?.status).toBe(ReservationStatus.RELEASED);
  });

  it('cancels the sale and returns the stock when the provider reports an error', async () => {
    const ctx = setup();
    ctx.gateway.process.mockResolvedValue(providerResult('ERROR'));

    const result = await ctx.service.process({ saleId: SALE_ID });

    expect(result.ok && result.value).toMatchObject({ saleStatus: SaleStatus.CANCELLED, paymentStatus: PaymentStatus.ERROR });
    expect(ctx.product).toMatchObject({ stockAvailable: 10, stockReserved: 0 });
  });

  it('keeps the stock reserved while the provider result is still pending', async () => {
    const ctx = setup();
    ctx.gateway.process.mockResolvedValue(providerResult('PENDING'));

    const result = await ctx.service.process({ saleId: SALE_ID });

    expect(result.ok && result.value.paymentStatus).toBe(PaymentStatus.PENDING);
    expect(ctx.product).toMatchObject({ stockAvailable: 8, stockReserved: 2 });
    expect(ctx.reservation?.status).toBe(ReservationStatus.ACTIVE);
  });

  it('fails without calling the provider when there is no pending payment for the sale', async () => {
    const ctx = setup({ payment: { status: PaymentStatus.APPROVED } });

    expect(await ctx.service.process({ saleId: SALE_ID })).toEqual({ ok: false, error: 'PENDING_PAYMENT_NOT_FOUND' });
    expect(ctx.gateway.process).not.toHaveBeenCalled();
  });

  it('reports the gateway as unavailable and leaves stock untouched when the provider call fails', async () => {
    const ctx = setup();
    ctx.gateway.process.mockRejectedValue(new Error('timeout'));

    expect(await ctx.service.process({ saleId: SALE_ID })).toEqual({ ok: false, error: 'GATEWAY_UNAVAILABLE' });
    expect(ctx.manager.save).not.toHaveBeenCalled();
  });

  it('does not settle twice when the payment was already settled concurrently', async () => {
    const ctx = setup();
    ctx.gateway.process.mockImplementation(async () => {
      if (ctx.payment) ctx.payment.status = PaymentStatus.APPROVED;
      return providerResult('DECLINED');
    });

    const result = await ctx.service.process({ saleId: SALE_ID });

    expect(result.ok && result.value.paymentStatus).toBe(PaymentStatus.APPROVED);
    expect(ctx.manager.save).not.toHaveBeenCalled();
  });

  it('fails when the reservation is no longer active', async () => {
    const ctx = setup({ reservation: null });
    ctx.gateway.process.mockResolvedValue(providerResult('APPROVED'));

    expect(await ctx.service.process({ saleId: SALE_ID })).toEqual({ ok: false, error: 'RESERVATION_NOT_ACTIVE' });
  });

  it('throws so the transaction rolls back when reserved stock is inconsistent', async () => {
    const ctx = setup({ product: { stockReserved: 1 } });
    ctx.gateway.process.mockResolvedValue(providerResult('APPROVED'));

    await expect(ctx.service.process({ saleId: SALE_ID })).rejects.toThrow('Reserved stock is inconsistent');
  });
});

describe('PaymentsService.pollPendingPayments', () => {
  it('settles payments whose provider status became final', async () => {
    const ctx = setup();
    ctx.gateway.getStatus.mockResolvedValue(providerResult('APPROVED'));

    await ctx.service.pollPendingPayments();

    expect(ctx.gateway.getStatus).toHaveBeenCalledWith('prov-1');
    expect(ctx.sale.status).toBe(SaleStatus.APPROVED);
  });

  it('skips payments that are still pending or have no provider reference yet', async () => {
    const stillPending = setup();
    stillPending.gateway.getStatus.mockResolvedValue(providerResult('PENDING'));
    await stillPending.service.pollPendingPayments();
    expect(stillPending.manager.save).not.toHaveBeenCalled();

    const notSent = setup({ payment: { providerReference: null } });
    await notSent.service.pollPendingPayments();
    expect(notSent.gateway.getStatus).not.toHaveBeenCalled();
  });

  it('keeps polling after a provider failure or a payment that cannot be settled', async () => {
    const failing = setup();
    failing.gateway.getStatus.mockRejectedValue(new Error('503'));
    await expect(failing.service.pollPendingPayments()).resolves.toBeUndefined();

    const orphan = setup({ reservation: null });
    orphan.gateway.getStatus.mockResolvedValue(providerResult('DECLINED'));
    await expect(orphan.service.pollPendingPayments()).resolves.toBeUndefined();
  });
});

describe('PaymentsService.getAcceptance', () => {
  it('returns the acceptance tokens from the gateway', async () => {
    const { service, gateway } = setup();
    gateway.getAcceptance.mockResolvedValue({ acceptanceToken: 'acc', personalDataAuthToken: 'pda' });
    await expect(service.getAcceptance()).resolves.toEqual({ acceptanceToken: 'acc', personalDataAuthToken: 'pda' });
  });
});

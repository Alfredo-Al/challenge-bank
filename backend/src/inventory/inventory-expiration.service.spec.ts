import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { IsNull, type DataSource } from 'typeorm';
import { InventoryReservation, PaymentStatus, PaymentTransaction, Product, ReservationStatus, Sale, SaleStatus } from '../database/entities/index.js';
import { InventoryExpirationService, RESERVATION_EXPIRED_REASON } from './inventory-expiration.service.js';

const SALE_ID = '00000000-0000-4000-8000-000000000001';

interface Options {
  reservation?: Partial<InventoryReservation> | null;
  product?: Partial<Product> | null;
  /** Rows closed by the "payment never sent" update; 0 means the payment is already with the provider. */
  paymentsClosed?: number;
}

function setup(options: Options = {}) {
  const reservation = options.reservation === null ? null : Object.assign(new InventoryReservation(), { id: 'res-1', saleId: SALE_ID, productId: 'prod-1', quantity: 2, status: ReservationStatus.ACTIVE, ...options.reservation });
  const product = options.product === null ? null : Object.assign(new Product(), { id: 'prod-1', stockAvailable: 8, stockReserved: 2, ...options.product });
  const rows = new Map<unknown, unknown>([
    [InventoryReservation, reservation],
    [Product, product],
  ]);
  const manager = {
    findOne: jest.fn(async (entity: unknown) => rows.get(entity) ?? null),
    save: jest.fn(async (row: unknown) => row),
    update: jest.fn(async (entity: unknown) => ({ affected: entity === PaymentTransaction ? options.paymentsClosed ?? 1 : 1 })),
  };
  const repository = { find: jest.fn(async () => (reservation ? [{ id: reservation.id }] : [])) };
  const dataSource = {
    transaction: (work: (m: typeof manager) => Promise<unknown>) => work(manager),
    getRepository: () => repository,
  } as unknown as DataSource;
  return { service: new InventoryExpirationService(dataSource), manager, repository, reservation, product };
}

let errorLog: jest.SpiedFunction<Logger['error']>;
beforeEach(() => {
  jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('InventoryExpirationService.release', () => {
  it('closes the unsent payment, returns the reserved units to stock and expires the sale', async () => {
    const { service, manager, reservation, product } = setup();

    await expect(service.release('res-1')).resolves.toBe(true);

    expect(manager.update).toHaveBeenCalledWith(
      PaymentTransaction,
      { saleId: SALE_ID, status: PaymentStatus.PENDING, submittedAt: IsNull() },
      { status: PaymentStatus.ERROR, failureReason: RESERVATION_EXPIRED_REASON },
    );
    expect(product).toMatchObject({ stockAvailable: 10, stockReserved: 0 });
    expect(reservation).toMatchObject({ status: ReservationStatus.EXPIRED, releasedAt: expect.any(Date) });
    expect(manager.update).toHaveBeenCalledWith(Sale, { id: SALE_ID, status: SaleStatus.PENDING }, { status: SaleStatus.EXPIRED });
  });

  it('keeps the reservation when the payment was already sent to the provider', async () => {
    const { service, manager, reservation, product } = setup({ paymentsClosed: 0 });

    await expect(service.release('res-1')).resolves.toBe(false);

    expect(reservation?.status).toBe(ReservationStatus.ACTIVE);
    expect(product).toMatchObject({ stockAvailable: 8, stockReserved: 2 });
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('expires the reservation without touching stock when reserved stock is inconsistent', async () => {
    const { service, manager, reservation, product } = setup({ product: { stockReserved: 1 } });

    await expect(service.release('res-1')).resolves.toBe(true);

    expect(product).toMatchObject({ stockAvailable: 8, stockReserved: 1 });
    expect(manager.save).not.toHaveBeenCalledWith(product);
    expect(reservation?.status).toBe(ReservationStatus.EXPIRED);
    expect(errorLog).toHaveBeenCalled();
  });

  it.each([
    ['the reservation does not exist', { reservation: null }],
    ['the reservation is no longer active', { reservation: { status: ReservationStatus.CONFIRMED } }],
  ])('does nothing when %s', async (_case, options) => {
    const { service, manager } = setup(options);
    await expect(service.release('res-1')).resolves.toBe(false);
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('throws so the transaction rolls back when the reserved product is missing', async () => {
    const { service } = setup({ product: null });
    await expect(service.release('res-1')).rejects.toThrow('lost its product');
  });
});

describe('InventoryExpirationService.expireReservations', () => {
  it('asks the database only for active reservations whose time is up and releases them', async () => {
    const { service, repository, reservation } = setup();

    await service.expireReservations();

    expect(repository.find).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ status: ReservationStatus.ACTIVE }) }));
    expect(reservation?.status).toBe(ReservationStatus.EXPIRED);
  });
});

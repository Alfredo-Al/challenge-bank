import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { InventoryReservation, Product, ReservationStatus, Sale, SaleStatus } from '../database/entities/index.js';
import { InventoryExpirationService } from './inventory-expiration.service.js';

const SALE_ID = '00000000-0000-4000-8000-000000000001';

function setup(options: { reservation?: Partial<InventoryReservation> | null; product?: Partial<Product> | null } = {}) {
  const reservation = options.reservation === null ? null : Object.assign(new InventoryReservation(), { id: 'res-1', saleId: SALE_ID, productId: 'prod-1', quantity: 2, status: ReservationStatus.ACTIVE, expiresAt: new Date(Date.now() - 1000), ...options.reservation });
  const product = options.product === null ? null : Object.assign(new Product(), { id: 'prod-1', stockAvailable: 8, stockReserved: 2, ...options.product });
  const rows = new Map<unknown, unknown>([
    [InventoryReservation, reservation],
    [Product, product],
  ]);
  const manager = {
    findOne: jest.fn(async (entity: unknown) => rows.get(entity) ?? null),
    save: jest.fn(async (row: unknown) => row),
    update: jest.fn(async () => undefined),
  };
  const repository = { find: jest.fn(async () => (reservation ? [reservation] : [])) };
  const dataSource = {
    transaction: (work: (m: typeof manager) => Promise<unknown>) => work(manager),
    getRepository: () => repository,
  } as unknown as DataSource;
  return { service: new InventoryExpirationService(dataSource), manager, reservation, product };
}

let errorLog: jest.SpiedFunction<Logger['error']>;
beforeEach(() => {
  jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('InventoryExpirationService.release', () => {
  it('returns the reserved units to available stock and expires the pending sale', async () => {
    const { service, manager, reservation, product } = setup();

    await expect(service.release('res-1')).resolves.toBe(true);

    expect(product).toMatchObject({ stockAvailable: 10, stockReserved: 0 });
    expect(reservation).toMatchObject({ status: ReservationStatus.EXPIRED, releasedAt: expect.any(Date) });
    expect(manager.update).toHaveBeenCalledWith(Sale, { id: SALE_ID, status: SaleStatus.PENDING }, { status: SaleStatus.EXPIRED });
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
    ['the product does not exist', { product: null }],
  ])('does nothing when %s', async (_case, options) => {
    const { service, manager } = setup(options);
    await expect(service.release('res-1')).resolves.toBe(false);
    expect(manager.save).not.toHaveBeenCalled();
  });
});

describe('InventoryExpirationService.expireReservations', () => {
  it('releases reservations whose time is up', async () => {
    const { service, reservation } = setup();
    await service.expireReservations();
    expect(reservation?.status).toBe(ReservationStatus.EXPIRED);
  });

  it('leaves reservations that have not expired yet', async () => {
    const { service, manager } = setup({ reservation: { expiresAt: new Date(Date.now() + 60_000) } });
    await service.expireReservations();
    expect(manager.findOne).not.toHaveBeenCalled();
  });
});

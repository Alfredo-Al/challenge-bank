import { jest } from '@jest/globals';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import {
  BusinessParameter,
  BusinessParameterKey,
  Customer,
  Delivery,
  InventoryReservation,
  PaymentStatus,
  PaymentTransaction,
  Product,
  ReservationStatus,
  Sale,
  SaleItem,
  SaleStatus,
} from '../database/entities/index.js';
import { SalesService } from './sales.service.js';

const SALE_ID = '00000000-0000-4000-8000-000000000001';
const CUSTOMER_ID = '00000000-0000-4000-8000-000000000002';
const PRODUCT_ID = '00000000-0000-4000-8000-000000000003';

const input = {
  customerId: CUSTOMER_ID,
  productId: PRODUCT_ID,
  quantity: 2,
  idempotencyKey: 'checkout-1',
  recipientName: 'Ana Perez',
  recipientPhone: '3001234567',
  address: 'Calle 1 # 2-3',
  city: 'Bogota',
};

const parameter = (key: BusinessParameterKey, value: number) => Object.assign(new BusinessParameter(), { key, integerValue: String(value), isActive: true });
const ALL_PARAMETERS = [
  parameter(BusinessParameterKey.BASE_FEE_COP, 5000),
  parameter(BusinessParameterKey.DELIVERY_FEE_COP, 10000),
  parameter(BusinessParameterKey.RESERVATION_MINUTES, 15),
];

interface Options {
  existingSale?: Sale | null;
  existingItem?: Partial<SaleItem>;
  customer?: Customer | null;
  product?: Partial<Product> | null;
  parameters?: BusinessParameter[];
}

function setup(options: Options = {}) {
  const customer = options.customer === undefined ? Object.assign(new Customer(), { id: CUSTOMER_ID }) : options.customer;
  const product = options.product === null ? null : Object.assign(new Product(), { id: PRODUCT_ID, name: 'Thermal bottle', priceCop: '89900', stockAvailable: 10, stockReserved: 0, isActive: true, ...options.product });

  const productQuery = {
    setLock: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getOne: jest.fn(async () => product),
  };
  const saved: unknown[] = [];
  const manager = {
    findOneOrFail: jest.fn(async () => Object.assign(new SaleItem(), { productId: PRODUCT_ID, productName: 'Thermal bottle', unitPriceCop: '89900', quantity: 2, subtotalCop: '179800', ...options.existingItem })),
    findOne: jest.fn(async (entity: unknown) => {
      if (entity === Sale) return options.existingSale ?? null;
      if (entity === Customer) return customer;
      return null;
    }),
    find: jest.fn(async () => options.parameters ?? ALL_PARAMETERS),
    createQueryBuilder: jest.fn(() => productQuery),
    create: jest.fn((entity: new () => object, data: object) => Object.assign(new entity(), data)),
    save: jest.fn(async (entityOrRow: unknown, row?: unknown) => {
      const value = row ?? entityOrRow;
      if (value instanceof Sale && !value.id) value.id = SALE_ID;
      saved.push(value);
      return value;
    }),
  };
  const dataSource = { transaction: (work: (m: typeof manager) => Promise<unknown>) => work(manager) } as unknown as DataSource;
  const savedOf = <T>(type: new () => T) => saved.filter((row): row is T => row instanceof type);
  return { service: new SalesService(dataSource), manager, product, productQuery, savedOf };
}

describe('SalesService.create', () => {
  it('reserves the stock and creates a pending sale with server-side totals', async () => {
    const { service, product, productQuery, savedOf } = setup();

    const summary = await service.create(input);

    expect(productQuery.setLock).toHaveBeenCalledWith('pessimistic_write');
    expect(product).toMatchObject({ stockAvailable: 8, stockReserved: 2 });
    expect(summary).toMatchObject({
      saleId: SALE_ID,
      status: SaleStatus.PENDING,
      unitPriceCop: 89900,
      quantity: 2,
      subtotalCop: 179800,
      baseFeeCop: 5000,
      deliveryFeeCop: 10000,
      totalCop: 194800,
    });
    expect(savedOf(Sale)[0]).toMatchObject({ customerId: CUSTOMER_ID, totalCop: '194800', idempotencyKey: 'checkout-1' });
    expect(savedOf(SaleItem)[0]).toMatchObject({ saleId: SALE_ID, productId: PRODUCT_ID, quantity: 2, subtotalCop: '179800' });
    expect(savedOf(Delivery)[0]).toMatchObject({ saleId: SALE_ID, city: 'Bogota', additionalInformation: null });
    expect(savedOf(InventoryReservation)[0]).toMatchObject({ saleId: SALE_ID, quantity: 2, status: ReservationStatus.ACTIVE });
    expect(savedOf(PaymentTransaction)[0]).toMatchObject({ saleId: SALE_ID, provider: 'EXTERNAL', status: PaymentStatus.PENDING, amountCop: '194800', idempotencyKey: 'checkout-1:payment' });
  });

  it('sets the reservation to expire after the configured minutes', async () => {
    jest.useFakeTimers({ now: new Date('2026-01-01T10:00:00Z') });
    try {
      const { service } = setup();
      const summary = await service.create(input);
      expect(summary).toMatchObject({ reservationExpiresAt: new Date('2026-01-01T10:15:00Z') });
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps the optional delivery notes', async () => {
    const { service, savedOf } = setup();
    await service.create({ ...input, additionalInformation: 'Ring twice' });
    expect(savedOf(Delivery)[0]).toMatchObject({ additionalInformation: 'Ring twice' });
  });

  const existingSale = () =>
    Object.assign(new Sale(), { id: SALE_ID, customerId: CUSTOMER_ID, status: SaleStatus.PENDING, idempotencyKey: 'checkout-1', baseFeeCop: '5000', deliveryFeeCop: '10000', totalCop: '194800' });

  it('returns the same summary for a repeated idempotency key without reserving stock again', async () => {
    const { service, manager, product } = setup({ existingSale: existingSale() });

    await expect(service.create(input)).resolves.toMatchObject({ saleId: SALE_ID, status: SaleStatus.PENDING, quantity: 2, subtotalCop: 179800, totalCop: 194800 });
    expect(manager.save).not.toHaveBeenCalled();
    expect(product).toMatchObject({ stockAvailable: 10, stockReserved: 0 });
  });

  it.each([
    ['another customer', { ...input, customerId: '00000000-0000-4000-8000-000000000009' }, {}],
    ['another quantity', { ...input, quantity: 3 }, {}],
    ['another product', input, { productId: '00000000-0000-4000-8000-000000000009' }],
  ])('fails with 409 when the idempotency key is reused for %s', async (_case, request, existingItem) => {
    const { service, manager } = setup({ existingSale: existingSale(), existingItem });
    await expect(service.create(request)).rejects.toBeInstanceOf(ConflictException);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('fails with 404 when the customer does not exist', async () => {
    const { service, manager } = setup({ customer: null });
    await expect(service.create(input)).rejects.toBeInstanceOf(NotFoundException);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('fails with 404 when the product does not exist or is inactive', async () => {
    const { service } = setup({ product: null });
    await expect(service.create(input)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('fails with 409 and reserves nothing when there is not enough stock', async () => {
    const { service, manager } = setup({ product: { stockAvailable: 1 } });
    await expect(service.create(input)).rejects.toThrow(new ConflictException('Insufficient stock'));
    expect(manager.save).not.toHaveBeenCalled();
  });

  it.each([BusinessParameterKey.BASE_FEE_COP, BusinessParameterKey.DELIVERY_FEE_COP, BusinessParameterKey.RESERVATION_MINUTES])(
    'fails with 409 when %s is not configured',
    async (missing) => {
      const { service, manager } = setup({ parameters: ALL_PARAMETERS.filter((p) => p.key !== missing) });
      await expect(service.create(input)).rejects.toBeInstanceOf(ConflictException);
      expect(manager.save).not.toHaveBeenCalled();
    },
  );
});

describe('SalesService.findStatus', () => {
  function withRows(rows: Map<unknown, unknown>) {
    const dataSource = { getRepository: (entity: unknown) => ({ findOne: async () => rows.get(entity) ?? null }) } as unknown as DataSource;
    return new SalesService(dataSource);
  }

  it('returns the sale, payment and reservation status', async () => {
    const createdAt = new Date('2026-01-01T10:00:00Z');
    const service = withRows(
      new Map<unknown, unknown>([
        [Sale, Object.assign(new Sale(), { id: SALE_ID, status: SaleStatus.APPROVED, totalCop: '194800', createdAt })],
        [SaleItem, Object.assign(new SaleItem(), { productName: 'Thermal bottle', quantity: 2 })],
        [PaymentTransaction, Object.assign(new PaymentTransaction(), { status: PaymentStatus.APPROVED, providerReference: 'prov-1' })],
        [InventoryReservation, Object.assign(new InventoryReservation(), { status: ReservationStatus.CONFIRMED })],
      ]),
    );

    await expect(service.findStatus(SALE_ID)).resolves.toEqual({
      saleId: SALE_ID,
      status: SaleStatus.APPROVED,
      paymentStatus: PaymentStatus.APPROVED,
      providerReference: 'prov-1',
      reservationStatus: ReservationStatus.CONFIRMED,
      productName: 'Thermal bottle',
      quantity: 2,
      totalCop: 194800,
      createdAt,
    });
  });

  it('returns nulls for related rows that do not exist', async () => {
    const service = withRows(new Map<unknown, unknown>([[Sale, Object.assign(new Sale(), { id: SALE_ID, status: SaleStatus.PENDING, totalCop: '1000' })]]));
    await expect(service.findStatus(SALE_ID)).resolves.toMatchObject({ paymentStatus: null, providerReference: null, reservationStatus: null, productName: null, quantity: null });
  });

  it('fails with 404 when the sale does not exist', async () => {
    await expect(withRows(new Map()).findStatus(SALE_ID)).rejects.toBeInstanceOf(NotFoundException);
  });
});

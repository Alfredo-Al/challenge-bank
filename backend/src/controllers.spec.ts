import { jest } from '@jest/globals';
import { CustomersController } from './customers/customers.controller.js';
import type { CustomersService } from './customers/customers.service.js';
import { DeliveriesController } from './deliveries/deliveries.controller.js';
import type { DeliveriesService } from './deliveries/deliveries.service.js';
import { HealthController } from './health/health.controller.js';
import { PaymentStatusPollingService } from './payments/payment-status-polling.service.js';
import type { PaymentsService } from './payments/payments.service.js';
import { ProductsController } from './products/products.controller.js';
import type { ProductsService } from './products/products.service.js';
import { SalesController } from './sales/sales.controller.js';
import type { SalesService } from './sales/sales.service.js';

// Controllers only translate HTTP to one service call; these tests pin that delegation.
const ID = '00000000-0000-4000-8000-000000000001';

describe('thin HTTP layer', () => {
  it('ProductsController lists and reads products through the service', async () => {
    const service = { findActive: jest.fn(async () => ['list']), findActiveById: jest.fn(async () => 'one') };
    const controller = new ProductsController(service as unknown as ProductsService);
    await expect(controller.findAll()).resolves.toEqual(['list']);
    await expect(controller.findOne(ID)).resolves.toBe('one');
    expect(service.findActiveById).toHaveBeenCalledWith(ID);
  });

  it('CustomersController creates customers through the service', async () => {
    const service = { create: jest.fn(async () => 'customer') };
    const input = { name: 'Ana', email: 'ana@example.com', phone: '300' };
    await expect(new CustomersController(service as unknown as CustomersService).create(input)).resolves.toBe('customer');
    expect(service.create).toHaveBeenCalledWith(input);
  });

  it('DeliveriesController creates deliveries through the service', async () => {
    const service = { create: jest.fn(async () => 'delivery') };
    const input = { saleId: ID, recipientName: 'Ana', recipientPhone: '300', address: 'Calle 1', city: 'Bogota' };
    await expect(new DeliveriesController(service as unknown as DeliveriesService).create(input)).resolves.toBe('delivery');
    expect(service.create).toHaveBeenCalledWith(input);
  });

  it('SalesController creates sales and reads their status through the service', async () => {
    const service = { create: jest.fn(async () => 'sale'), findStatus: jest.fn(async () => 'status') };
    const controller = new SalesController(service as unknown as SalesService);
    const input = { customerId: ID, productId: ID, quantity: 1, idempotencyKey: 'k', recipientName: 'Ana', recipientPhone: '300', address: 'Calle 1', city: 'Bogota' };
    await expect(controller.create(input)).resolves.toBe('sale');
    await expect(controller.findStatus(ID)).resolves.toBe('status');
    expect(service.findStatus).toHaveBeenCalledWith(ID);
  });

  it('HealthController reports the service as up', () => {
    expect(new HealthController().check()).toEqual({ status: 'ok', service: 'backend', timestamp: expect.any(String) });
  });

  it('PaymentStatusPollingService delegates each scheduled run to the payments service', async () => {
    const payments = { pollPendingPayments: jest.fn(async () => undefined) };
    await new PaymentStatusPollingService(payments as unknown as PaymentsService).poll();
    expect(payments.pollPendingPayments).toHaveBeenCalledTimes(1);
  });
});

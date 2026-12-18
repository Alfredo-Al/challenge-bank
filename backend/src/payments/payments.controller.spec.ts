import { jest } from '@jest/globals';
import { BadGatewayException, ConflictException, NotFoundException } from '@nestjs/common';
import { err, ok } from '../common/result.js';
import { PaymentStatus, SaleStatus } from '../database/entities/index.js';
import { PaymentsController } from './payments.controller.js';
import type { PaymentsService } from './payments.service.js';

const SALE_ID = '00000000-0000-4000-8000-000000000001';
const input = { saleId: SALE_ID, providerCardToken: 'tok_test', acceptanceToken: 'acc', personalDataAuthToken: 'pda' };

function controllerReturning(result: Awaited<ReturnType<PaymentsService['process']>>) {
  const service = { process: jest.fn(async () => result) } as unknown as PaymentsService;
  return new PaymentsController(service);
}

describe('PaymentsController.process', () => {
  it('returns the payment summary on success', async () => {
    const summary = { saleId: SALE_ID, saleStatus: SaleStatus.APPROVED, paymentStatus: PaymentStatus.APPROVED, providerReference: 'prov-1' };
    await expect(controllerReturning(ok(summary)).process(input)).resolves.toEqual(summary);
  });

  it.each([
    ['PENDING_PAYMENT_NOT_FOUND', NotFoundException],
    ['RESERVATION_NOT_ACTIVE', ConflictException],
    ['GATEWAY_UNAVAILABLE', BadGatewayException],
  ] as const)('maps %s to %p', async (error, exception) => {
    await expect(controllerReturning(err(error)).process(input)).rejects.toBeInstanceOf(exception);
  });
});

describe('PaymentsController.acceptance', () => {
  it('returns the provider acceptance tokens from the service', async () => {
    const tokens = { acceptanceToken: 'acc', personalDataAuthToken: 'pda' };
    const service = { getAcceptance: jest.fn(async () => tokens) } as unknown as PaymentsService;
    await expect(new PaymentsController(service).acceptance()).resolves.toEqual(tokens);
  });
});

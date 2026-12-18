import { validate } from 'class-validator';
import { ProcessPaymentDto } from './process-payment.dto.js';

const payment = (overrides: Partial<ProcessPaymentDto> = {}) =>
  Object.assign(new ProcessPaymentDto(), { saleId: '00000000-0000-4000-8000-000000000001', providerCardToken: 'tok_test', acceptanceToken: 'acc', personalDataAuthToken: 'pda', ...overrides });

const invalidProperties = async (dto: ProcessPaymentDto) => (await validate(dto)).map((error) => error.property);

describe('ProcessPaymentDto', () => {
  it('accepts a sale id with the card token and both acceptance tokens', async () => {
    await expect(invalidProperties(payment())).resolves.toEqual([]);
  });

  it.each([
    ['saleId', { saleId: 'not-a-uuid' }],
    ['providerCardToken', { providerCardToken: '' }],
    ['acceptanceToken', { acceptanceToken: '' }],
    ['personalDataAuthToken', { personalDataAuthToken: '' }],
  ])('rejects a missing or invalid %s', async (property, overrides) => {
    await expect(invalidProperties(payment(overrides))).resolves.toEqual([property]);
  });
});

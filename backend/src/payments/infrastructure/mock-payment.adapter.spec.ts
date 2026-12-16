import { MockPaymentAdapter } from './mock-payment.adapter.js';

describe('MockPaymentAdapter', () => {
  const adapter = new MockPaymentAdapter();

  it.each(['APPROVED', 'DECLINED', 'PENDING'] as const)('returns the configured %s outcome', async (outcome) => {
    await expect(adapter.process({ amountCop: 1000, idempotencyKey: 'test-key', outcome })).resolves.toMatchObject({ status: outcome, provider: 'MOCK' });
  });

  it('returns a deterministic error without contacting a real provider', async () => {
    await expect(adapter.process({ amountCop: 1000, idempotencyKey: 'test-key', outcome: 'ERROR' })).resolves.toEqual({ status: 'ERROR', provider: 'MOCK', providerReference: null, failureReason: 'Simulated provider error' });
  });

  it('keeps pending payments pending when polling', async () => {
    await expect(adapter.getStatus('mock_reference')).resolves.toEqual({ status: 'PENDING', provider: 'MOCK', providerReference: 'mock_reference', failureReason: null });
  });

  it('returns local acceptance data in mock mode', async () => {
    await expect(adapter.getAcceptance()).resolves.toEqual({ acceptanceToken: 'mock_acceptance', personalDataAuthToken: 'mock_personal_data' });
  });
});

import { jest } from '@jest/globals';
import { BadGatewayException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { PaymentRequest } from '../application/payment-gateway.port.js';
import { ExternalPaymentAdapter } from './external-payment.adapter.js';

const BASE_URL = 'https://sandbox.test/v1';
const ENV = {
  PAYMENT_API_BASE_URL: BASE_URL,
  PAYMENT_PUBLIC_KEY: 'pub_test',
  PAYMENT_PRIVATE_KEY: 'prv_test',
  PAYMENT_INTEGRITY_SECRET: 'integrity_test',
};

const request: PaymentRequest = {
  amountCop: 104900,
  idempotencyKey: 'checkout-1:payment',
  providerCardToken: 'tok_test',
  acceptanceToken: 'acceptance',
  personalDataAuthToken: 'personal-data',
  customerEmail: 'ana@example.com',
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

let fetchMock: jest.SpiedFunction<typeof fetch>;
const savedEnv = { ...process.env };

beforeEach(() => {
  Object.assign(process.env, ENV);
  fetchMock = jest.spyOn(globalThis, 'fetch');
});
afterEach(() => {
  fetchMock.mockRestore();
  process.env = { ...savedEnv };
});

const adapter = new ExternalPaymentAdapter();

describe('ExternalPaymentAdapter.process', () => {
  it('creates the card transaction in cents with the integrity signature and the private key', async () => {
    fetchMock.mockResolvedValue(json({ data: { id: 'prov-1', status: 'APPROVED' } }));

    await expect(adapter.process(request)).resolves.toEqual({ status: 'APPROVED', provider: 'EXTERNAL', providerReference: 'prov-1', failureReason: null });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/transactions`);
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer prv_test' });
    const expectedSignature = createHash('sha256').update('checkout-1:payment10490000COPintegrity_test').digest('hex');
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    expect(body).toEqual({
      acceptance_token: 'acceptance',
      accept_personal_auth: 'personal-data',
      amount_in_cents: 10490000,
      currency: 'COP',
      customer_email: 'ana@example.com',
      reference: 'checkout-1:payment',
      signature: expectedSignature,
      payment_method: { type: 'CARD', token: 'tok_test', installments: 1 },
      payment_method_type: 'CARD',
    });
  });

  it('treats any non-final provider status as pending', async () => {
    fetchMock.mockResolvedValue(json({ data: { id: 'prov-1', status: 'PENDING' } }));
    await expect(adapter.process(request)).resolves.toMatchObject({ status: 'PENDING', failureReason: null });
  });

  it.each(['DECLINED', 'ERROR'])('returns the provider message as failure reason when %s', async (status) => {
    fetchMock.mockResolvedValue(json({ data: { id: 'prov-1', status, status_message: 'Insufficient funds' } }));
    await expect(adapter.process(request)).resolves.toMatchObject({ status, failureReason: 'Insufficient funds' });
  });

  it('uses a generic failure reason when the provider gives none', async () => {
    fetchMock.mockResolvedValue(json({ data: { id: 'prov-1', status: 'DECLINED' } }));
    await expect(adapter.process(request)).resolves.toMatchObject({ failureReason: 'Payment provider transaction failed' });
  });

  it('rejects without calling the provider when the card token or acceptance data is missing', async () => {
    await expect(adapter.process({ ...request, providerCardToken: undefined })).rejects.toBeInstanceOf(BadGatewayException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['the error reason', { error: { reason: 'Invalid token' } }, 'Payment provider rejected the transaction: Invalid token'],
    ['the error messages', { error: { messages: ['a', 'b'] } }, 'Payment provider rejected the transaction: a, b'],
    ['a generic message', {}, 'Payment provider transaction could not be created'],
  ])('fails with 502 and %s when the provider rejects the request', async (_case, body, message) => {
    fetchMock.mockResolvedValue(json(body, 422));
    await expect(adapter.process(request)).rejects.toThrow(new BadGatewayException(message));
  });
});

describe('ExternalPaymentAdapter.getStatus', () => {
  it('reads the transaction by its provider id', async () => {
    fetchMock.mockResolvedValue(json({ data: { id: 'prov/1', status: 'DECLINED', status_message: 'Rejected' } }));

    await expect(adapter.getStatus('prov/1')).resolves.toEqual({ status: 'DECLINED', provider: 'EXTERNAL', providerReference: 'prov/1', failureReason: 'Rejected' });
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE_URL}/transactions/prov%2F1`);
  });

  it('maps unknown statuses to pending', async () => {
    fetchMock.mockResolvedValue(json({ data: { id: 'prov-1', status: 'VOIDED' } }));
    await expect(adapter.getStatus('prov-1')).resolves.toMatchObject({ status: 'PENDING', failureReason: null });
  });

  it('uses a generic failure reason when the provider gives none', async () => {
    fetchMock.mockResolvedValue(json({ data: { id: 'prov-1', status: 'ERROR' } }));
    await expect(adapter.getStatus('prov-1')).resolves.toMatchObject({ failureReason: 'Payment provider transaction failed' });
  });

  it('fails with 502 when the status cannot be read', async () => {
    fetchMock.mockResolvedValue(json({}, 404));
    await expect(adapter.getStatus('prov-1')).rejects.toBeInstanceOf(BadGatewayException);
  });
});

describe('ExternalPaymentAdapter.getAcceptance', () => {
  it('returns both acceptance tokens using the public key', async () => {
    fetchMock.mockResolvedValue(json({ data: { presigned_acceptance: { acceptance_token: 'acc' }, presigned_personal_data_auth: { acceptance_token: 'pda' } } }));

    await expect(adapter.getAcceptance()).resolves.toEqual({ acceptanceToken: 'acc', personalDataAuthToken: 'pda' });
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ 'x-merchant-public-key': 'pub_test' });
  });

  it.each([
    ['the request fails', json({}, 500)],
    ['the personal data token is missing', json({ data: { presigned_acceptance: { acceptance_token: 'acc' } } })],
  ])('fails with 502 when %s', async (_case, response) => {
    fetchMock.mockResolvedValue(response);
    await expect(adapter.getAcceptance()).rejects.toBeInstanceOf(BadGatewayException);
  });
});

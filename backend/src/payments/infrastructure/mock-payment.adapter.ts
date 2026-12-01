import { Injectable } from '@nestjs/common';
import { PaymentGateway, PaymentRequest, PaymentResult } from '../application/payment-gateway.port.js';

@Injectable()
export class MockPaymentAdapter implements PaymentGateway {
  async process(request: PaymentRequest): Promise<PaymentResult> {
    if (request.outcome === 'ERROR') {
      return { status: 'ERROR', provider: 'MOCK', providerReference: null, failureReason: 'Simulated provider error' };
    }

    return {
      status: request.outcome,
      provider: 'MOCK',
      providerReference: `mock_${request.idempotencyKey}`,
      failureReason: request.outcome === 'DECLINED' ? 'Simulated decline' : null,
    };
  }
}

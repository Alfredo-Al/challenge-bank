import { Injectable } from '@nestjs/common';
import { PaymentGateway, PaymentRequest, PaymentResult } from '../application/payment-gateway.port.js';

@Injectable()
export class MockPaymentAdapter implements PaymentGateway {
  async process(request: PaymentRequest): Promise<PaymentResult> {
    const outcome = request.outcome ?? 'PENDING';
    if (outcome === 'ERROR') {
      return { status: 'ERROR', provider: 'MOCK', providerReference: null, failureReason: 'Simulated provider error' };
    }

    return {
      status: outcome,
      provider: 'MOCK',
      providerReference: `mock_${request.idempotencyKey}`,
      failureReason: outcome === 'DECLINED' ? 'Simulated decline' : null,
    };
  }
}

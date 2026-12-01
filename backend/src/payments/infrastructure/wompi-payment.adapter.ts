import { BadGatewayException, Injectable } from '@nestjs/common';
import type { PaymentGateway, PaymentRequest, PaymentResult } from '../application/payment-gateway.port.js';

@Injectable()
export class WompiPaymentAdapter implements PaymentGateway {
  async process(request: PaymentRequest): Promise<PaymentResult> {
    if (!request.wompiToken || !request.acceptanceToken || !request.personalDataAuthToken || !request.customerEmail) {
      throw new BadGatewayException('Wompi payment data is incomplete');
    }
    const baseUrl = process.env.WOMPI_BASE_URL!;
    const reference = request.idempotencyKey;
    const signature = await this.sign(`${reference}${request.amountCop * 100}COP${process.env.WOMPI_INTEGRITY_SECRET!}`);
    const response = await fetch(`${baseUrl}/transactions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.WOMPI_PRIVATE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        acceptance_token: request.acceptanceToken,
        accept_personal_auth: request.personalDataAuthToken,
        amount_in_cents: request.amountCop * 100,
        currency: 'COP',
        customer_email: request.customerEmail,
        reference,
        signature,
        payment_method: { type: 'CARD', token: request.wompiToken, installments: 1 },
        payment_method_type: 'CARD',
      }),
    });
    const body = (await response.json()) as { data?: { id?: string; status?: string; status_message?: string } };
    if (!response.ok || !body.data?.id) throw new BadGatewayException('Wompi transaction could not be created');
    const status = body.data.status === 'APPROVED' || body.data.status === 'DECLINED' || body.data.status === 'ERROR' ? body.data.status : 'PENDING';
    return { status, provider: 'WOMPI', providerReference: body.data.id, failureReason: status === 'DECLINED' || status === 'ERROR' ? body.data.status_message ?? 'Wompi payment failed' : null };
  }

  private async sign(value: string) {
    const bytes = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }
}

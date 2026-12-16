import { BadGatewayException, Injectable } from '@nestjs/common';
import type { PaymentGateway, PaymentRequest, PaymentResult } from '../application/payment-gateway.port.js';

@Injectable()
export class ExternalPaymentAdapter implements PaymentGateway {
  async process(request: PaymentRequest): Promise<PaymentResult> {
    if (!request.providerCardToken || !request.acceptanceToken || !request.personalDataAuthToken || !request.customerEmail) {
      throw new BadGatewayException('Payment provider data is incomplete');
    }
    const baseUrl = process.env.PAYMENT_API_BASE_URL!;
    const reference = request.idempotencyKey;
    const signature = await this.sign(`${reference}${request.amountCop * 100}COP${process.env.PAYMENT_INTEGRITY_SECRET!}`);
    const response = await fetch(`${baseUrl}/transactions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.PAYMENT_PRIVATE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        acceptance_token: request.acceptanceToken,
        accept_personal_auth: request.personalDataAuthToken,
        amount_in_cents: request.amountCop * 100,
        currency: 'COP',
        customer_email: request.customerEmail,
        reference,
        signature,
        payment_method: { type: 'CARD', token: request.providerCardToken, installments: 1 },
        payment_method_type: 'CARD',
      }),
    });
    const body = (await response.json()) as { data?: { id?: string; status?: string; status_message?: string }; error?: { type?: string; reason?: string; messages?: string[] } };
    if (!response.ok || !body.data?.id) {
      const providerMessage = body.error?.reason ?? body.error?.messages?.join(', ');
      throw new BadGatewayException(providerMessage ? `Payment provider rejected the transaction: ${providerMessage}` : 'Payment provider transaction could not be created');
    }
    const status = body.data.status === 'APPROVED' || body.data.status === 'DECLINED' || body.data.status === 'ERROR' ? body.data.status : 'PENDING';
    return { status, provider: 'EXTERNAL', providerReference: body.data.id, failureReason: status === 'DECLINED' || status === 'ERROR' ? body.data.status_message ?? 'Payment provider transaction failed' : null };
  }

  async getStatus(providerReference: string): Promise<PaymentResult> {
    const response = await fetch(`${process.env.PAYMENT_API_BASE_URL}/transactions/${encodeURIComponent(providerReference)}`, {
      headers: { Authorization: `Bearer ${process.env.PAYMENT_PRIVATE_KEY}` },
    });
    const body = (await response.json()) as { data?: { id?: string; status?: string; status_message?: string } };
    if (!response.ok || !body.data?.id) throw new BadGatewayException('Payment provider transaction status could not be retrieved');
    const status = body.data.status === 'APPROVED' || body.data.status === 'DECLINED' || body.data.status === 'ERROR' ? body.data.status : 'PENDING';
    return { status, provider: 'EXTERNAL', providerReference: body.data.id, failureReason: status === 'DECLINED' || status === 'ERROR' ? body.data.status_message ?? 'Payment provider transaction failed' : null };
  }

  async getAcceptance() {
    const response = await fetch(`${process.env.PAYMENT_API_BASE_URL}/merchants/info`, {
      headers: { 'x-merchant-public-key': process.env.PAYMENT_PUBLIC_KEY! },
    });
    const body = (await response.json()) as { data?: { presigned_acceptance?: { acceptance_token: string }; presigned_personal_data_auth?: { acceptance_token: string } } };
    if (!response.ok || !body.data?.presigned_acceptance || !body.data.presigned_personal_data_auth) throw new BadGatewayException('Payment acceptance data is unavailable');
    return { acceptanceToken: body.data.presigned_acceptance.acceptance_token, personalDataAuthToken: body.data.presigned_personal_data_auth.acceptance_token };
  }

  private async sign(value: string) {
    const bytes = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }
}

export type MockPaymentOutcome = 'APPROVED' | 'DECLINED' | 'PENDING' | 'ERROR';

export interface PaymentRequest {
  amountCop: number;
  idempotencyKey: string;
  outcome?: MockPaymentOutcome;
  customerEmail?: string;
  providerCardToken?: string;
  acceptanceToken?: string;
  personalDataAuthToken?: string;
}

export interface PaymentResult {
  status: MockPaymentOutcome;
  provider: string;
  providerReference: string | null;
  failureReason: string | null;
}

export interface PaymentGateway {
  process(request: PaymentRequest): Promise<PaymentResult>;
  getStatus(providerReference: string): Promise<PaymentResult>;
  getAcceptance(): Promise<{ acceptanceToken: string; personalDataAuthToken: string }>;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

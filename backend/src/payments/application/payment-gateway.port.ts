export type PaymentOutcome = 'APPROVED' | 'DECLINED' | 'PENDING' | 'ERROR';

export interface PaymentRequest {
  amountCop: number;
  /** Unique per payment; the provider rejects a second transaction with the same reference. */
  reference: string;
  customerEmail: string;
  providerCardToken: string;
  acceptanceToken: string;
  personalDataAuthToken: string;
}

export interface PaymentResult {
  status: PaymentOutcome;
  providerReference: string;
  failureReason: string | null;
}

export interface PaymentGateway {
  process(request: PaymentRequest): Promise<PaymentResult>;
  getStatus(providerReference: string): Promise<PaymentResult>;
  getAcceptance(): Promise<{ acceptanceToken: string; personalDataAuthToken: string }>;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

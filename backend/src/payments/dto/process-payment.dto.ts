import { IsIn, IsUUID } from 'class-validator';
import type { MockPaymentOutcome } from '../application/payment-gateway.port.js';

export class ProcessPaymentDto {
  @IsUUID()
  saleId!: string;

  @IsIn(['APPROVED', 'DECLINED', 'PENDING', 'ERROR'])
  outcome!: MockPaymentOutcome;
}

import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import type { MockPaymentOutcome } from '../application/payment-gateway.port.js';

export class ProcessPaymentDto {
  @IsUUID()
  saleId!: string;

  @IsOptional()
  @IsIn(['APPROVED', 'DECLINED', 'PENDING', 'ERROR'])
  outcome?: MockPaymentOutcome;

  @IsOptional()
  @IsString()
  providerCardToken?: string;

  @IsOptional()
  @IsString()
  acceptanceToken?: string;

  @IsOptional()
  @IsString()
  personalDataAuthToken?: string;

  @IsOptional()
  @IsString()
  customerEmail?: string;
}

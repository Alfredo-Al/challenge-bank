import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentTransaction } from '../database/entities/payment-transaction.entity.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { PAYMENT_GATEWAY } from './application/payment-gateway.port.js';
import { ExternalPaymentAdapter } from './infrastructure/external-payment.adapter.js';
import { PaymentStatusPollingService } from './payment-status-polling.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([PaymentTransaction])],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaymentStatusPollingService, ExternalPaymentAdapter, { provide: PAYMENT_GATEWAY, useExisting: ExternalPaymentAdapter }],
})
export class PaymentsModule {}

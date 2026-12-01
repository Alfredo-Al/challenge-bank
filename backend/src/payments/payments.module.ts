import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentTransaction } from '../database/entities/payment-transaction.entity.js';
import { MockPaymentAdapter } from './infrastructure/mock-payment.adapter.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { PAYMENT_GATEWAY } from './application/payment-gateway.port.js';

@Module({
  imports: [TypeOrmModule.forFeature([PaymentTransaction])],
  controllers: [PaymentsController],
  providers: [PaymentsService, MockPaymentAdapter, { provide: PAYMENT_GATEWAY, useExisting: MockPaymentAdapter }],
})
export class PaymentsModule {}

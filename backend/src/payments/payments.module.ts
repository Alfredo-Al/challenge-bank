import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentTransaction } from '../database/entities/payment-transaction.entity.js';
import { MockPaymentAdapter } from './infrastructure/mock-payment.adapter.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { PAYMENT_GATEWAY } from './application/payment-gateway.port.js';
import { ExternalPaymentAdapter } from './infrastructure/external-payment.adapter.js';
import { PaymentStatusPollingService } from './payment-status-polling.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([PaymentTransaction])],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaymentStatusPollingService, MockPaymentAdapter, ExternalPaymentAdapter, {
    provide: PAYMENT_GATEWAY,
    inject: [MockPaymentAdapter, ExternalPaymentAdapter],
    useFactory: (mock: MockPaymentAdapter, external: ExternalPaymentAdapter) => process.env.PAYMENT_PROVIDER === 'EXTERNAL' ? external : mock,
  }],
})
export class PaymentsModule {}

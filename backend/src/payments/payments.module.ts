import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentTransaction } from '../database/entities/payment-transaction.entity.js';
import { MockPaymentAdapter } from './infrastructure/mock-payment.adapter.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { PAYMENT_GATEWAY } from './application/payment-gateway.port.js';
import { WompiPaymentAdapter } from './infrastructure/wompi-payment.adapter.js';

@Module({
  imports: [TypeOrmModule.forFeature([PaymentTransaction])],
  controllers: [PaymentsController],
  providers: [PaymentsService, MockPaymentAdapter, WompiPaymentAdapter, {
    provide: PAYMENT_GATEWAY,
    inject: [MockPaymentAdapter, WompiPaymentAdapter],
    useFactory: (mock: MockPaymentAdapter, wompi: WompiPaymentAdapter) => process.env.PAYMENT_PROVIDER === 'WOMPI' ? wompi : mock,
  }],
})
export class PaymentsModule {}

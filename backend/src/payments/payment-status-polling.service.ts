import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PaymentsService } from './payments.service.js';

@Injectable()
export class PaymentStatusPollingService {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Cron('*/30 * * * * *')
  poll() {
    return this.paymentsService.pollPendingPayments();
  }
}

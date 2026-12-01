import { Body, Controller, Post } from '@nestjs/common';
import { ProcessPaymentDto } from './dto/process-payment.dto.js';
import { PaymentsService } from './payments.service.js';

@Controller('api/v1/payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('process')
  process(@Body() input: ProcessPaymentDto) {
    return this.paymentsService.process(input);
  }

  @Post('webhook')
  webhook(@Body() event: Record<string, any>) {
    return this.paymentsService.handleWebhook(event);
  }
}

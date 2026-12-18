import { BadGatewayException, Body, ConflictException, Controller, Get, HttpException, NotFoundException, Post } from '@nestjs/common';
import { ProcessPaymentDto } from './dto/process-payment.dto.js';
import type { PaymentError } from './payment.errors.js';
import { PaymentsService } from './payments.service.js';

const HTTP_ERRORS: Record<PaymentError, () => HttpException> = {
  PENDING_PAYMENT_NOT_FOUND: () => new NotFoundException('Pending payment not found'),
  RESERVATION_NOT_ACTIVE: () => new ConflictException('The stock reservation expired; start the purchase again'),
  GATEWAY_UNAVAILABLE: () => new BadGatewayException('Payment provider is unavailable, please try again'),
};

@Controller('api/v1/payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('process')
  async process(@Body() input: ProcessPaymentDto) {
    const result = await this.paymentsService.process(input);
    if (!result.ok) throw HTTP_ERRORS[result.error]();
    return result.value;
  }

  @Get('acceptance')
  acceptance() {
    return this.paymentsService.getAcceptance();
  }
}

import { BadGatewayException, Body, ConflictException, Controller, Get, HttpException, NotFoundException, Post, UseGuards } from '@nestjs/common';
import { RateLimitGuard } from '../common/rate-limit.js';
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
  @UseGuards(RateLimitGuard)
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

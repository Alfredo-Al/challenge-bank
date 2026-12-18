import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { RateLimitGuard } from '../common/rate-limit.js';
import { CreateSaleDto } from './dto/create-sale.dto.js';
import { SalesService } from './sales.service.js';

@Controller('api/v1/sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Post()
  @UseGuards(RateLimitGuard)
  create(@Body() input: CreateSaleDto) {
    return this.salesService.create(input);
  }

  @Get(':id/status')
  findStatus(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.salesService.findStatus(id);
  }
}

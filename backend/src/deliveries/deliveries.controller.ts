import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { DeliveriesService } from './deliveries.service.js';

@Controller('api/v1/deliveries')
export class DeliveriesController {
  constructor(private readonly deliveriesService: DeliveriesService) {}

  @Get(':saleId')
  findBySale(@Param('saleId', new ParseUUIDPipe()) saleId: string) {
    return this.deliveriesService.findBySale(saleId);
  }
}

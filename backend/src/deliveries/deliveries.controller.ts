import { Body, Controller, Post } from '@nestjs/common';
import { CreateDeliveryDto } from './dto/create-delivery.dto.js';
import { DeliveriesService } from './deliveries.service.js';

@Controller('api/v1/deliveries')
export class DeliveriesController {
  constructor(private readonly deliveriesService: DeliveriesService) {}

  @Post()
  create(@Body() input: CreateDeliveryDto) {
    return this.deliveriesService.create(input);
  }
}

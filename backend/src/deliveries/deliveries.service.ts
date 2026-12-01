import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Delivery } from '../database/entities/delivery.entity.js';
import { CreateDeliveryDto } from './dto/create-delivery.dto.js';

@Injectable()
export class DeliveriesService {
  constructor(@InjectRepository(Delivery) private readonly deliveries: Repository<Delivery>) {}

  async create(input: CreateDeliveryDto): Promise<Delivery> {
    return this.deliveries.save(
      this.deliveries.create({
        saleId: input.saleId,
        recipientName: input.recipientName,
        recipientPhone: input.recipientPhone,
        address: input.address,
        city: input.city,
        additionalInformation: input.additionalInformation ?? null,
      }),
    );
  }
}

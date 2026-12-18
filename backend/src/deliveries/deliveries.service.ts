import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Delivery } from '../database/entities/delivery.entity.js';

/** Deliveries are created with their sale and become READY when its payment is approved. */
@Injectable()
export class DeliveriesService {
  constructor(@InjectRepository(Delivery) private readonly deliveries: Repository<Delivery>) {}

  async findBySale(saleId: string): Promise<Delivery> {
    const delivery = await this.deliveries.findOne({ where: { saleId } });
    if (!delivery) throw new NotFoundException('Delivery not found');
    return delivery;
  }
}

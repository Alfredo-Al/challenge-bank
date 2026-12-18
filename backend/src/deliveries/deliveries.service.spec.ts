import { jest } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { Delivery } from '../database/entities/delivery.entity.js';
import { DeliveryStatus } from '../database/entities/enums.js';
import { DeliveriesService } from './deliveries.service.js';

const SALE_ID = '00000000-0000-4000-8000-000000000001';

const serviceFinding = (delivery: Delivery | null) =>
  new DeliveriesService({ findOne: jest.fn(async () => delivery) } as unknown as Repository<Delivery>);

describe('DeliveriesService.findBySale', () => {
  it('returns the delivery of the sale', async () => {
    const delivery = Object.assign(new Delivery(), { saleId: SALE_ID, city: 'Bogota', status: DeliveryStatus.READY });
    await expect(serviceFinding(delivery).findBySale(SALE_ID)).resolves.toBe(delivery);
  });

  it('fails with 404 when the sale has no delivery', async () => {
    await expect(serviceFinding(null).findBySale(SALE_ID)).rejects.toBeInstanceOf(NotFoundException);
  });
});

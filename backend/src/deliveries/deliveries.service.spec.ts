import { jest } from '@jest/globals';
import type { Repository } from 'typeorm';
import { Delivery } from '../database/entities/delivery.entity.js';
import { DeliveriesService } from './deliveries.service.js';

const SALE_ID = '00000000-0000-4000-8000-000000000001';
const input = { saleId: SALE_ID, recipientName: 'Ana Perez', recipientPhone: '3001234567', address: 'Calle 1 # 2-3', city: 'Bogota' };

function setup() {
  const repository = {
    create: jest.fn((data: object) => Object.assign(new Delivery(), data)),
    save: jest.fn(async (delivery: Delivery) => delivery),
  };
  return { service: new DeliveriesService(repository as unknown as Repository<Delivery>), repository };
}

describe('DeliveriesService.create', () => {
  it('stores the delivery with empty notes when none are given', async () => {
    const { service } = setup();
    await expect(service.create(input)).resolves.toMatchObject({ ...input, additionalInformation: null });
  });

  it('keeps the delivery notes', async () => {
    const { service } = setup();
    await expect(service.create({ ...input, additionalInformation: 'Ring twice' })).resolves.toMatchObject({ additionalInformation: 'Ring twice' });
  });
});

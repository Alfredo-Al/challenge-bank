import { validate } from 'class-validator';
import { CreateDeliveryDto } from './create-delivery.dto.js';

const delivery = (overrides: Partial<CreateDeliveryDto> = {}) =>
  Object.assign(new CreateDeliveryDto(), {
    saleId: '00000000-0000-4000-8000-000000000001',
    recipientName: 'Ana Perez',
    recipientPhone: '3001234567',
    address: 'Calle 1 # 2-3',
    city: 'Bogota',
    ...overrides,
  });

const invalidProperties = async (dto: CreateDeliveryDto) => (await validate(dto)).map((error) => error.property);

describe('CreateDeliveryDto', () => {
  it('accepts a complete delivery with optional notes', async () => {
    await expect(invalidProperties(delivery({ additionalInformation: 'Ring twice' }))).resolves.toEqual([]);
  });

  it.each([
    ['saleId', { saleId: 'not-a-uuid' }],
    ['recipientName', { recipientName: '' }],
    ['recipientPhone', { recipientPhone: '' }],
    ['address', { address: '' }],
    ['city', { city: 'x'.repeat(121) }],
    ['additionalInformation', { additionalInformation: 'x'.repeat(2001) }],
  ])('rejects an invalid %s', async (property, overrides) => {
    await expect(invalidProperties(delivery(overrides))).resolves.toEqual([property]);
  });
});

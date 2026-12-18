import { validate } from 'class-validator';
import { CreateCustomerDto } from './create-customer.dto.js';

const customer = (overrides: Partial<CreateCustomerDto> = {}) =>
  Object.assign(new CreateCustomerDto(), { name: 'Ana Perez', email: 'ana@example.com', phone: '3001234567', ...overrides });

const invalidProperties = async (dto: CreateCustomerDto) => (await validate(dto)).map((error) => error.property);

describe('CreateCustomerDto', () => {
  it('accepts a complete customer', async () => {
    await expect(invalidProperties(customer())).resolves.toEqual([]);
  });

  it.each([
    ['name', { name: '' }],
    ['name', { name: 'x'.repeat(161) }],
    ['email', { email: 'not-an-email' }],
    ['phone', { phone: '' }],
    ['phone', { phone: '1'.repeat(41) }],
  ])('rejects an invalid %s', async (property, overrides) => {
    await expect(invalidProperties(customer(overrides))).resolves.toEqual([property]);
  });
});

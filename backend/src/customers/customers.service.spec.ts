import { jest } from '@jest/globals';
import type { Repository } from 'typeorm';
import { Customer } from '../database/entities/customer.entity.js';
import { CustomersService } from './customers.service.js';

describe('CustomersService.create', () => {
  it('upserts the customer by normalized email and returns the stored row', async () => {
    const stored = Object.assign(new Customer(), { id: 'cust-1', name: 'Ana Perez', email: 'ana@example.com', phone: '3001234567' });
    const repository = {
      upsert: jest.fn(async () => undefined),
      findOneOrFail: jest.fn(async () => stored),
    };
    const service = new CustomersService(repository as unknown as Repository<Customer>);

    await expect(service.create({ name: ' Ana Perez ', email: ' Ana@Example.COM ', phone: ' 3001234567 ' })).resolves.toBe(stored);

    expect(repository.upsert).toHaveBeenCalledWith({ name: 'Ana Perez', email: 'ana@example.com', phone: '3001234567' }, ['email']);
    expect(repository.findOneOrFail).toHaveBeenCalledWith({ where: { email: 'ana@example.com' } });
  });
});

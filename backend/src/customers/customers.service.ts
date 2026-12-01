import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Customer } from '../database/entities/customer.entity.js';
import { CreateCustomerDto } from './dto/create-customer.dto.js';

@Injectable()
export class CustomersService {
  constructor(@InjectRepository(Customer) private readonly customers: Repository<Customer>) {}

  async create(input: CreateCustomerDto): Promise<Customer> {
    const email = input.email.trim().toLowerCase();

    await this.customers.upsert(
      {
        name: input.name.trim(),
        email,
        phone: input.phone.trim(),
      },
      ['email'],
    );

    return this.customers.findOneOrFail({ where: { email } });
  }
}

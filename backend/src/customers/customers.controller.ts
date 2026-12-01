import { Body, Controller, Post } from '@nestjs/common';
import { CreateCustomerDto } from './dto/create-customer.dto.js';
import { CustomersService } from './customers.service.js';

@Controller('api/v1/customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Post()
  create(@Body() input: CreateCustomerDto) {
    return this.customersService.create(input);
  }
}

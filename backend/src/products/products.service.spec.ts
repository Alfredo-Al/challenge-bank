import { jest } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { Product } from '../database/entities/product.entity.js';
import { ProductsService } from './products.service.js';

const PRODUCT_ID = '00000000-0000-4000-8000-000000000003';
const bottle = Object.assign(new Product(), { id: PRODUCT_ID, name: 'Thermal bottle', description: '750 ml', priceCop: '89900', stockAvailable: 10, stockReserved: 3, isActive: true });

function serviceWith(products: Product[]) {
  const repository = {
    find: jest.fn(async () => products),
    findOne: jest.fn(async () => products[0] ?? null),
  };
  return { service: new ProductsService(repository as unknown as Repository<Product>), repository };
}

describe('ProductsService', () => {
  it('lists active products with the price as a number and without internal stock counters', async () => {
    const { service, repository } = serviceWith([bottle]);

    await expect(service.findActive()).resolves.toEqual([{ id: PRODUCT_ID, name: 'Thermal bottle', description: '750 ml', priceCop: 89900, stockAvailable: 10, isActive: true }]);
    expect(repository.find).toHaveBeenCalledWith(expect.objectContaining({ where: { isActive: true } }));
  });

  it('returns one active product by id', async () => {
    const { service, repository } = serviceWith([bottle]);

    await expect(service.findActiveById(PRODUCT_ID)).resolves.toMatchObject({ id: PRODUCT_ID, priceCop: 89900 });
    expect(repository.findOne).toHaveBeenCalledWith({ where: { id: PRODUCT_ID, isActive: true } });
  });

  it('fails with 404 when the product does not exist or is inactive', async () => {
    await expect(serviceWith([]).service.findActiveById(PRODUCT_ID)).rejects.toBeInstanceOf(NotFoundException);
  });
});

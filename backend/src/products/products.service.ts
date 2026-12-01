import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from '../database/entities/product.entity.js';
import { ProductResponseDto } from './dto/product-response.dto.js';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly products: Repository<Product>,
  ) {}

  async findActive(): Promise<ProductResponseDto[]> {
    const products = await this.products.find({
      where: { isActive: true },
      order: { createdAt: 'ASC' },
    });

    return products.map((product) => this.toResponse(product));
  }

  async findActiveById(id: string): Promise<ProductResponseDto> {
    const product = await this.products.findOne({ where: { id, isActive: true } });
    if (!product) throw new NotFoundException('Product not found');
    return this.toResponse(product);
  }

  private toResponse(product: Product): ProductResponseDto {
    return {
      id: product.id,
      name: product.name,
      description: product.description,
      priceCop: Number(product.priceCop),
      stockAvailable: product.stockAvailable,
      isActive: product.isActive,
    };
  }
}

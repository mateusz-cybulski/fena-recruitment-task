import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { ProductListDto } from './product.dto.js';
import { toProductDto } from './product.mapper.js';
import { Product } from './product.entity.js';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
  ) {}

  async list(): Promise<ProductListDto> {
    const products = await this.products.find({
      relations: { prices: true },
      order: { name: 'ASC', prices: { currency: 'ASC' } },
    });
    return { items: products.map(toProductDto) };
  }
}

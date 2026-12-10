import { ApiProperty } from '@nestjs/swagger';
import {
  PRODUCT_CATEGORY_VALUES,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
  type ProductCategory,
} from '@src/settings.js';
import type { Product } from './product.entity.js';

export class ProductPriceDto {
  @ApiProperty({ enum: SUPPORTED_CURRENCY_CODES })
  currency: CurrencyCode;

  @ApiProperty({
    description: 'Net price in minor units (pence, cents)',
    example: 18_900,
  })
  netAmountMinor: number;
}

export class ProductDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  shortDescription: string;

  @ApiProperty({ enum: PRODUCT_CATEGORY_VALUES, nullable: true, type: String })
  category: ProductCategory | null;

  @ApiProperty({
    description: 'Units on hand; 0 when none are left, backorders included',
  })
  inStock: number;

  @ApiProperty()
  allowSellingWhenOutOfStock: boolean;

  @ApiProperty({
    type: [ProductPriceDto],
    description:
      'One per currency the product is sold in; a customer whose currency is missing cannot order it',
  })
  prices: ProductPriceDto[];
}

export class ProductListDto {
  @ApiProperty({ type: [ProductDto] })
  items: ProductDto[];
}

export function toProductDto(product: Product): ProductDto {
  if (!product.prices) {
    throw new Error(`Prices of product ${product.id} were not loaded`);
  }
  return {
    id: product.id,
    name: product.name,
    shortDescription: product.shortDescription,
    category: product.category,
    inStock: Math.max(product.inStock, 0),
    allowSellingWhenOutOfStock: product.allowSellingWhenOutOfStock,
    prices: product.prices.map((price) => ({
      currency: price.currency,
      netAmountMinor: price.netAmountMinor,
    })),
  };
}

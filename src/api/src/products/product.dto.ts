import { ApiProperty } from '@nestjs/swagger';
import type { CurrencyCode, ProductCategory } from '@src/settings.js';

export class ProductPriceDto {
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

  name: string;
  shortDescription: string;
  category: ProductCategory | null;

  @ApiProperty({
    description: 'Units on hand; 0 when none are left, backorders included',
  })
  inStock: number;

  allowSellingWhenOutOfStock: boolean;

  @ApiProperty({
    description:
      'One per currency the product is sold in; a customer whose currency is missing cannot order it',
  })
  prices: ProductPriceDto[];
}

export class ProductListDto {
  items: ProductDto[];
}

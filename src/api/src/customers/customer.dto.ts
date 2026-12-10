import { ApiProperty } from '@nestjs/swagger';
import type {
  CountryCode,
  CurrencyCode,
  ProductCategory,
} from '@src/settings.js';
import type { CouponStatus } from './coupon-status.js';

export class CustomerCouponDto {
  @ApiProperty({ example: 'WELCOME10' })
  code: string;

  @ApiProperty({ minimum: 1, maximum: 100 })
  discountPercentage: number;

  @ApiProperty({ description: 'Null: the coupon discounts the whole order' })
  category: ProductCategory | null;

  @ApiProperty({
    description:
      'Only an available coupon can be applied; a reserved one is held by an order awaiting payment',
  })
  status: CouponStatus;
}

export class CustomerDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  name: string;

  @ApiProperty({ example: 'alice@example.com' })
  email: string;

  deliveryCountry: CountryCode;
  orderCurrency: CurrencyCode;
  coupons: CustomerCouponDto[];
}

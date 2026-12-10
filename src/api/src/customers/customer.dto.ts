import { ApiProperty } from '@nestjs/swagger';
import {
  PRODUCT_CATEGORY_VALUES,
  SUPPORTED_COUNTRY_CODES,
  SUPPORTED_CURRENCY_CODES,
  type CountryCode,
  type CurrencyCode,
  type ProductCategory,
} from '@src/settings.js';
import {
  COUPON_STATUS_VALUES,
  couponStatus,
  type CouponStatus,
} from './coupon-status.js';
import type { Customer } from './customer.entity.js';

export class CustomerCouponDto {
  @ApiProperty({ example: 'WELCOME10' })
  code: string;

  @ApiProperty({ minimum: 1, maximum: 100 })
  discountPercentage: number;

  @ApiProperty({
    enum: PRODUCT_CATEGORY_VALUES,
    nullable: true,
    type: String,
    description: 'Null: the coupon discounts the whole order',
  })
  category: ProductCategory | null;

  @ApiProperty({
    enum: COUPON_STATUS_VALUES,
    description:
      'Only an available coupon can be applied; a reserved one is held by an order awaiting payment',
  })
  status: CouponStatus;
}

export class CustomerDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ example: 'alice@example.com' })
  email: string;

  @ApiProperty({ enum: SUPPORTED_COUNTRY_CODES })
  deliveryCountry: CountryCode;

  @ApiProperty({ enum: SUPPORTED_CURRENCY_CODES })
  orderCurrency: CurrencyCode;

  @ApiProperty({ type: [CustomerCouponDto] })
  coupons: CustomerCouponDto[];
}

export function toCustomerDto(customer: Customer): CustomerDto {
  if (!customer.discountCoupons) {
    throw new Error(`Coupons of customer ${customer.id} were not loaded`);
  }
  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    deliveryCountry: customer.deliveryCountry,
    orderCurrency: customer.orderCurrency,
    coupons: customer.discountCoupons.map((coupon) => ({
      code: coupon.code,
      discountPercentage: coupon.discountPercentage,
      category: coupon.category,
      status: couponStatus(coupon),
    })),
  };
}

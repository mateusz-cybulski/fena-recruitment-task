import { ApiProperty } from '@nestjs/swagger';
import type {
  CountryCode,
  CurrencyCode,
  ProductCategory,
} from '@src/settings.js';
import type { OrderStatus, PaymentStatus } from './order.entity.js';

export class OrderCustomerDto {
  name: string;
  email: string;
  deliveryCountry: CountryCode;
}

export class OrderCouponDto {
  code: string;
  discountPercentage: number;
  category: ProductCategory | null;
}

export class OrderLineDto {
  @ApiProperty({ format: 'uuid' })
  productId: string;

  productName: string;
  productCategory: ProductCategory | null;
  quantity: number;

  @ApiProperty({ description: 'Net, in minor units' })
  unitNetPriceMinor: number;

  @ApiProperty({ description: 'unitNetPriceMinor × quantity' })
  netAmountMinor: number;

  discountAmountMinor: number;
}

export class OrderDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'FEN-000123' })
  number: string;

  status: OrderStatus;
  paymentStatus: PaymentStatus;
  customer: OrderCustomerDto;
  currency: CurrencyCode;

  @ApiProperty({ example: 2000, description: '2000 = 20%' })
  vatRateBasisPoints: number;

  coupon: OrderCouponDto | null;
  lines: OrderLineDto[];
  netTotalMinor: number;
  discountTotalMinor: number;
  vatTotalMinor: number;

  @ApiProperty({ description: 'Amount payable: net − discount + VAT' })
  totalMinor: number;

  createdAt: Date;

  @ApiProperty({ description: 'Unpaid orders expire at this time' })
  expiresAt: Date;
}

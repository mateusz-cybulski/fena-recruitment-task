import { ApiProperty } from '@nestjs/swagger';
import {
  PRODUCT_CATEGORY_VALUES,
  SUPPORTED_COUNTRY_CODES,
  SUPPORTED_CURRENCY_CODES,
  type CountryCode,
  type CurrencyCode,
  type ProductCategory,
} from '@src/settings.js';
import { formatOrderNumber } from './order-number.js';
import {
  ORDER_STATUS_VALUES,
  PAYMENT_STATUS_VALUES,
  type Order,
  type OrderStatus,
  type PaymentStatus,
} from './order.entity.js';

export class OrderCustomerDto {
  @ApiProperty()
  name: string;

  @ApiProperty()
  email: string;

  @ApiProperty({ enum: SUPPORTED_COUNTRY_CODES })
  deliveryCountry: CountryCode;
}

export class OrderCouponDto {
  @ApiProperty()
  code: string;

  @ApiProperty()
  discountPercentage: number;

  @ApiProperty({ enum: PRODUCT_CATEGORY_VALUES, nullable: true, type: String })
  category: ProductCategory | null;
}

export class OrderLineDto {
  @ApiProperty({ format: 'uuid' })
  productId: string;

  @ApiProperty()
  productName: string;

  @ApiProperty({ enum: PRODUCT_CATEGORY_VALUES, nullable: true, type: String })
  productCategory: ProductCategory | null;

  @ApiProperty()
  quantity: number;

  @ApiProperty({ description: 'Net, in minor units' })
  unitNetPriceMinor: number;

  @ApiProperty({ description: 'unitNetPriceMinor × quantity' })
  netAmountMinor: number;

  @ApiProperty()
  discountAmountMinor: number;
}

export class OrderDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'FEN-000123' })
  number: string;

  @ApiProperty({ enum: ORDER_STATUS_VALUES })
  status: OrderStatus;

  @ApiProperty({ enum: PAYMENT_STATUS_VALUES })
  paymentStatus: PaymentStatus;

  @ApiProperty({ type: OrderCustomerDto })
  customer: OrderCustomerDto;

  @ApiProperty({ enum: SUPPORTED_CURRENCY_CODES })
  currency: CurrencyCode;

  @ApiProperty({ example: 2000, description: '2000 = 20%' })
  vatRateBasisPoints: number;

  @ApiProperty({ type: OrderCouponDto, nullable: true })
  coupon: OrderCouponDto | null;

  @ApiProperty({ type: [OrderLineDto] })
  lines: OrderLineDto[];

  @ApiProperty()
  netTotalMinor: number;

  @ApiProperty()
  discountTotalMinor: number;

  @ApiProperty()
  vatTotalMinor: number;

  @ApiProperty({ description: 'Amount payable: net − discount + VAT' })
  totalMinor: number;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty({ description: 'Unpaid orders expire at this time' })
  expiresAt: Date;
}

export function toOrderDto(order: Order): OrderDto {
  if (!order.lines) {
    throw new Error(`Lines of order ${order.id} were not loaded`);
  }
  return {
    id: order.id,
    number: formatOrderNumber(order.number),
    status: order.status,
    paymentStatus: order.paymentStatus,
    customer: {
      name: order.customerName,
      email: order.customerEmail,
      deliveryCountry: order.deliveryCountry,
    },
    currency: order.currency,
    vatRateBasisPoints: order.vatRateBasisPoints,
    coupon:
      order.couponCode !== null && order.couponDiscountPercentage !== null
        ? {
            code: order.couponCode,
            discountPercentage: order.couponDiscountPercentage,
            category: order.couponCategory,
          }
        : null,
    lines: [...order.lines]
      .sort((left, right) => left.productName.localeCompare(right.productName))
      .map((line) => ({
        productId: line.productId,
        productName: line.productName,
        productCategory: line.productCategory,
        quantity: line.quantity,
        unitNetPriceMinor: line.unitNetPriceMinor,
        netAmountMinor: line.netAmountMinor,
        discountAmountMinor: line.discountAmountMinor,
      })),
    netTotalMinor: order.netTotalMinor,
    discountTotalMinor: order.discountTotalMinor,
    vatTotalMinor: order.vatTotalMinor,
    totalMinor: order.totalMinor,
    createdAt: order.createdAt,
    expiresAt: order.expiresAt,
  };
}

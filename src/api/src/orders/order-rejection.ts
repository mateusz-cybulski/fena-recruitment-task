import { UnprocessableEntityException } from '@nestjs/common';
import type { CouponStatus } from '@src/customers/coupon-status.js';

export type ShortProduct = {
  productId: string;
  productName: string;
  requested: number;
  available: number;
};

export type OrderRejection =
  | { code: 'customer_not_found' }
  | { code: 'product_not_found'; productIds: string[] }
  | { code: 'product_not_priced_in_currency'; productIds: string[] }
  | { code: 'insufficient_stock'; products: ShortProduct[] }
  | { code: 'coupon_not_found'; couponCode: string }
  | {
      code: 'coupon_not_available';
      couponCode: string;
      reason: Exclude<CouponStatus, 'available'>;
    }
  | { code: 'coupon_not_applicable'; couponCode: string }
  | { code: 'amount_too_large' }
  | { code: 'idempotency_key_reused' };

export type OrderRejectionCode = OrderRejection['code'];

export const ORDER_REJECTION_MESSAGES: Record<OrderRejectionCode, string> = {
  customer_not_found: 'No customer has this email',
  product_not_found: 'Some products do not exist',
  product_not_priced_in_currency:
    "Some products are not sold in the customer's currency",
  insufficient_stock: 'Some products do not have enough stock',
  coupon_not_found: 'The customer has no coupon with this code',
  coupon_not_available: 'The coupon cannot be used',
  coupon_not_applicable: 'The order has no product the coupon applies to',
  amount_too_large: 'The order total is too large',
  idempotency_key_reused:
    'This Idempotency-Key was already used for a different order',
};

// Thrown inside the transaction so that it rolls back, then answered with 422.
export class OrderRejectedError extends Error {
  constructor(readonly rejection: OrderRejection) {
    super(ORDER_REJECTION_MESSAGES[rejection.code]);
  }
}

export function toUnprocessableEntity(rejection: OrderRejection) {
  return new UnprocessableEntityException({
    statusCode: 422,
    error: 'Unprocessable Entity',
    message: ORDER_REJECTION_MESSAGES[rejection.code],
    ...rejection,
  });
}

import {
  ConflictException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { PaymentStatus } from '@src/orders/order.entity.js';

export type PaymentRejection =
  | { code: 'order_not_payable'; reason: Exclude<PaymentStatus, 'pending'> }
  | { code: 'payment_in_progress' }
  | { code: 'idempotency_key_reused' };

export type PaymentRejectionCode = PaymentRejection['code'];

export const PAYMENT_REJECTION_MESSAGES: Record<PaymentRejectionCode, string> =
  {
    order_not_payable: 'The order can no longer be paid',
    payment_in_progress: 'Another payment of this order is in progress',
    idempotency_key_reused:
      'This Idempotency-Key was already used for a different payment',
  };

export class PaymentRejectedError extends Error {
  constructor(readonly rejection: PaymentRejection) {
    super(PAYMENT_REJECTION_MESSAGES[rejection.code]);
  }
}

export function toHttpException(rejection: PaymentRejection) {
  const body = {
    message: PAYMENT_REJECTION_MESSAGES[rejection.code],
    ...rejection,
  };
  switch (rejection.code) {
    case 'order_not_payable':
    case 'payment_in_progress':
      return new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        ...body,
      });
    case 'idempotency_key_reused':
      return new UnprocessableEntityException({
        statusCode: 422,
        error: 'Unprocessable Entity',
        ...body,
      });
  }
}

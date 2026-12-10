import type { PaymentDto } from './payment.dto.js';
import type { Payment } from './payment.entity.js';

export function toPaymentDto(payment: Payment): PaymentDto {
  return {
    id: payment.id,
    method: payment.method,
    status: payment.status,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    failureReason: payment.failureReason,
    createdAt: payment.createdAt,
  };
}

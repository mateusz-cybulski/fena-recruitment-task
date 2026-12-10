import { formatOrderNumber } from './order-number.js';
import type { OrderDto } from './order.dto.js';
import type { Order } from './order.entity.js';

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

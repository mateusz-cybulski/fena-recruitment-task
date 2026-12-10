import type { DataSource } from 'typeorm';
import type { Customer } from '@src/customers/customer.entity.js';
import { Order } from '@src/orders/order.entity.js';

export async function insertOrder(
  dataSource: DataSource,
  customer: Customer,
  idempotencyKey: string,
  statuses: Pick<Order, 'status' | 'paymentStatus'>,
) {
  const orders = dataSource.getRepository(Order);
  await orders.insert({
    customerId: customer.id,
    idempotencyKey,
    idempotencyRequestHash: '0'.repeat(64),
    ...statuses,
    customerName: customer.name,
    customerEmail: customer.email,
    deliveryCountry: customer.deliveryCountry,
    currency: customer.orderCurrency,
    vatRateBasisPoints: 2000,
    netTotalMinor: 1000,
    discountTotalMinor: 0,
    vatTotalMinor: 200,
    totalMinor: 1200,
    expiresAt: new Date(),
  });
  return orders.findOneByOrFail({ customerId: customer.id, idempotencyKey });
}

export const expireNow = (dataSource: DataSource, orderId: string) =>
  dataSource
    .getRepository(Order)
    .update(orderId, { expiresAt: () => "now() - interval '1 second'" });

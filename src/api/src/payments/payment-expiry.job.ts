import { Injectable, Logger } from '@nestjs/common';
import { DataSource, In, IsNull, type EntityManager } from 'typeorm';
import { Customer } from '@src/customers/customer.entity.js';
import { DiscountCoupon } from '@src/customers/discount-coupon.entity.js';
import { EmailNotification } from '@src/notifications/email-notification.entity.js';
import { OrderLine } from '@src/orders/order-line.entity.js';
import { Order } from '@src/orders/order.entity.js';
import { Product } from '@src/products/product.entity.js';
import {
  WORKER_BATCH_SIZE,
  WORKER_POLL_INTERVAL_MILLISECONDS,
} from '@src/settings.js';
import type { PollingJob } from '@src/worker/polling-job.js';

const sumBy = <Item>(
  items: Item[],
  key: (item: Item) => string,
  amount: (item: Item) => number,
) => {
  const totals = new Map<string, number>();
  for (const item of items) {
    totals.set(key(item), (totals.get(key(item)) ?? 0) + amount(item));
  }
  // Rows are updated in id order, as orders reserve them, so concurrent transactions cannot deadlock.
  return [...totals].sort(([left], [right]) => left.localeCompare(right));
};

@Injectable()
export class PaymentExpiryJob implements PollingJob {
  readonly name = 'payment-expiry';
  readonly intervalMilliseconds =
    WORKER_POLL_INTERVAL_MILLISECONDS.paymentExpiry;
  private readonly logger = new Logger(PaymentExpiryJob.name);

  constructor(private readonly dataSource: DataSource) {}

  async run(): Promise<void> {
    let expired: number;
    do {
      expired = await this.dataSource.transaction((manager) =>
        this.expireBatch(manager),
      );
      if (expired > 0) this.logger.log('Unpaid orders expired', { expired });
    } while (expired === WORKER_BATCH_SIZE);
  }

  private async expireBatch(manager: EntityManager): Promise<number> {
    const due = await manager
      .getRepository(Order)
      .createQueryBuilder('due_order')
      .where(
        "due_order.payment_status = 'pending' AND due_order.expires_at <= now()",
      )
      .orderBy('due_order.expires_at')
      .limit(WORKER_BATCH_SIZE)
      .setLock('pessimistic_write')
      .setOnLocked('skip_locked')
      .getMany();
    if (due.length === 0) return 0;
    const orderIds = due.map((order) => order.id);

    await manager.update(
      Order,
      { id: In(orderIds), paymentStatus: 'pending' },
      {
        status: 'cancelled',
        paymentStatus: 'expired',
        expiredAt: () => 'now()',
      },
    );
    await this.giveBackStock(manager, orderIds);
    await manager.update(
      DiscountCoupon,
      { reservedByOrderId: In(orderIds), redeemedAt: IsNull() },
      { reservedByOrderId: null },
    );
    for (const [customerId, count] of sumBy(
      due,
      (order) => order.customerId,
      () => 1,
    )) {
      await manager.increment(
        Customer,
        { id: customerId },
        'abandonedOrdersCount',
        count,
      );
    }
    await manager.insert(
      EmailNotification,
      due.map((order) => ({
        orderId: order.id,
        type: 'payment_expired' as const,
        recipient: order.customerEmail,
        nextAttemptAt: () => 'now()',
      })),
    );
    return due.length;
  }

  private async giveBackStock(manager: EntityManager, orderIds: string[]) {
    const lines = await manager.findBy(OrderLine, { orderId: In(orderIds) });
    for (const [productId, quantity] of sumBy(
      lines,
      (line) => line.productId,
      (line) => line.quantity,
    )) {
      await manager.increment(Product, { id: productId }, 'inStock', quantity);
    }
  }
}

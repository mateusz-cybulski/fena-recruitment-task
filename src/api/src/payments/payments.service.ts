import { randomUUID } from 'node:crypto';
import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource, IsNull, Raw, type EntityManager } from 'typeorm';
import { Customer } from '@src/customers/customer.entity.js';
import { DiscountCoupon } from '@src/customers/discount-coupon.entity.js';
import { isUniqueViolation } from '@src/database/postgres-error.js';
import { EmailNotification } from '@src/notifications/email-notification.entity.js';
import type { OrderDto } from '@src/orders/order.dto.js';
import { Order } from '@src/orders/order.entity.js';
import { toOrderDto } from '@src/orders/order.mapper.js';
import { PaymentGateway, type ChargeResult } from './payment-gateway.js';
import { PaymentRejectedError } from './payment-rejection.js';
import { hashPaymentRequest, type PayOrderRequest } from './payment-request.js';
import type { PaymentDto } from './payment.dto.js';
import { Payment } from './payment.entity.js';
import { toPaymentDto } from './payment.mapper.js';
import { SIMULATED_PAYMENT_METHOD } from './simulated-payment-gateway.js';

const IDEMPOTENCY_CONSTRAINT = 'payment_order_idempotency_key';
const ONE_ACTIVE_PAYMENT_CONSTRAINT = 'payment_one_active_per_order';
const ORDER_NOT_PAYABLE_FAILURE = 'order_not_payable';

export type PaymentResult = {
  payment: PaymentDto;
  order: OrderDto;
  replayed: boolean;
};

type StartedPayment =
  | { kind: 'started'; payment: Payment; order: Order }
  | { kind: 'replayed'; paymentId: string };

const stillPayable = () => Raw((column) => `${column} > now()`);

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly gateway: PaymentGateway,
  ) {}

  async pay(
    orderId: string,
    idempotencyKey: string,
    request: PayOrderRequest,
  ): Promise<PaymentResult> {
    const started = await this.start(
      orderId,
      idempotencyKey,
      hashPaymentRequest(request),
    );
    if (started.kind === 'replayed') {
      return this.result(started.paymentId, true);
    }
    const { payment, order } = started;

    if (payment.method === 'fully_discounted') {
      const confirmed = await this.confirm(payment, order, null);
      if (!confirmed) await this.fail(payment, ORDER_NOT_PAYABLE_FAILURE);
      return this.result(payment.id, false);
    }

    const charge = await this.charge(payment, request);
    if (charge.status === 'failed') {
      await this.fail(payment, charge.failureReason);
      return this.result(payment.id, false);
    }
    const confirmed = await this.confirm(
      payment,
      order,
      charge.providerReference,
    );
    if (!confirmed) {
      // The order expired while the provider was charging: the customer must not pay for it.
      await this.gateway.cancel(charge.providerReference);
      await this.fail(payment, ORDER_NOT_PAYABLE_FAILURE);
    }
    return this.result(payment.id, false);
  }

  private async start(
    orderId: string,
    idempotencyKey: string,
    requestHash: string,
  ): Promise<StartedPayment> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const order = await manager.findOneBy(Order, { id: orderId });
        if (!order) throw new NotFoundException('No order has this id');

        const existing = await manager.findOneBy(Payment, {
          orderId,
          idempotencyKey,
        });
        if (existing) return this.replay(existing, requestHash);

        await this.assertPayable(manager, order);
        const payment = manager.create(Payment, {
          id: randomUUID(),
          orderId,
          idempotencyKey,
          idempotencyRequestHash: requestHash,
          method: order.totalMinor === 0 ? 'fully_discounted' : 'card',
          status: 'processing',
          amountMinor: order.totalMinor,
          currency: order.currency,
        });
        await manager.insert(Payment, payment);
        return { kind: 'started', payment, order };
      });
    } catch (error) {
      if (isUniqueViolation(error, IDEMPOTENCY_CONSTRAINT)) {
        const existing = await this.dataSource
          .getRepository(Payment)
          .findOneByOrFail({ orderId, idempotencyKey });
        return this.replay(existing, requestHash);
      }
      if (isUniqueViolation(error, ONE_ACTIVE_PAYMENT_CONSTRAINT)) {
        const order = await this.dataSource
          .getRepository(Order)
          .findOneByOrFail({ id: orderId });
        throw new PaymentRejectedError(
          order.paymentStatus === 'pending'
            ? { code: 'payment_in_progress' }
            : { code: 'order_not_payable', reason: order.paymentStatus },
        );
      }
      throw error;
    }
  }

  private replay(existing: Payment, requestHash: string): StartedPayment {
    if (existing.idempotencyRequestHash !== requestHash) {
      throw new PaymentRejectedError({ code: 'idempotency_key_reused' });
    }
    if (existing.status === 'processing') {
      throw new PaymentRejectedError({ code: 'payment_in_progress' });
    }
    return { kind: 'replayed', paymentId: existing.id };
  }

  private async assertPayable(manager: EntityManager, order: Order) {
    const payable = await manager.existsBy(Order, {
      id: order.id,
      paymentStatus: 'pending',
      expiresAt: stillPayable(),
    });
    if (payable) return;
    throw new PaymentRejectedError({
      code: 'order_not_payable',
      reason:
        order.paymentStatus === 'pending' ? 'expired' : order.paymentStatus,
    });
  }

  private async charge(
    payment: Payment,
    request: PayOrderRequest,
  ): Promise<ChargeResult> {
    try {
      return await this.gateway.charge({
        idempotencyKey: payment.id,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        paymentMethodToken:
          request.simulatedOutcome === 'failed'
            ? SIMULATED_PAYMENT_METHOD.declined
            : SIMULATED_PAYMENT_METHOD.succeeding,
      });
    } catch (error) {
      // The provider may have charged the card: the attempt stays processing until its result is known.
      this.logger.error('The payment provider did not answer', {
        paymentId: payment.id,
        error: error instanceof Error ? error.message : String(error),
      });
      throw new ServiceUnavailableException(
        'The payment provider did not answer; the payment will be checked again',
      );
    }
  }

  private confirm(
    payment: Payment,
    order: Order,
    providerReference: string | null,
  ): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const paid = await manager.update(
        Order,
        { id: order.id, paymentStatus: 'pending', expiresAt: stillPayable() },
        { status: 'confirmed', paymentStatus: 'paid', paidAt: () => 'now()' },
      );
      if (!paid.affected) return false;

      await this.completeAttempt(manager, payment, {
        status: 'succeeded',
        providerReference,
      });
      await manager.update(
        DiscountCoupon,
        { reservedByOrderId: order.id, redeemedAt: IsNull() },
        { redeemedAt: () => 'now()' },
      );
      await manager.increment(
        Customer,
        { id: order.customerId },
        'completedOrdersCount',
        1,
      );
      await manager.insert(EmailNotification, {
        orderId: order.id,
        type: 'order_confirmed',
        recipient: order.customerEmail,
        nextAttemptAt: () => 'now()',
      });
      return true;
    });
  }

  private fail(payment: Payment, failureReason: string) {
    return this.dataSource.transaction((manager) =>
      this.completeAttempt(manager, payment, {
        status: 'failed',
        failureReason,
      }),
    );
  }

  private async completeAttempt(
    manager: EntityManager,
    payment: Payment,
    outcome: Pick<Payment, 'status'> &
      Partial<Pick<Payment, 'providerReference' | 'failureReason'>>,
  ) {
    const result = await manager.update(
      Payment,
      { id: payment.id, status: 'processing' },
      outcome,
    );
    if (!result.affected) {
      throw new Error(`Payment ${payment.id} was no longer processing`);
    }
  }

  private async result(
    paymentId: string,
    replayed: boolean,
  ): Promise<PaymentResult> {
    const payment = await this.dataSource
      .getRepository(Payment)
      .findOneByOrFail({ id: paymentId });
    const order = await this.dataSource.getRepository(Order).findOneOrFail({
      where: { id: payment.orderId },
      relations: { lines: true },
    });
    return {
      payment: toPaymentDto(payment),
      order: toOrderDto(order),
      replayed,
    };
  }
}

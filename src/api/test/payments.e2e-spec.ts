import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { Customer } from '@src/customers/customer.entity.js';
import { DiscountCoupon } from '@src/customers/discount-coupon.entity.js';
import { SEED_CUSTOMERS } from '@src/database/seed/data/customers.js';
import { SEED_PRODUCTS } from '@src/database/seed/data/products.js';
import { seedDatabase } from '@src/database/seed/seed.js';
import { EmailNotification } from '@src/notifications/email-notification.entity.js';
import { Order } from '@src/orders/order.entity.js';
import {
  PaymentGateway,
  type ChargeRequest,
  type ChargeResult,
} from '@src/payments/payment-gateway.js';
import { Payment } from '@src/payments/payment.entity.js';
import { SimulatedPaymentGateway } from '@src/payments/simulated-payment-gateway.js';
import { createTestApp } from './support/test-app.js';

const [ALICE, SEAN, OLIVIA, NIAMH] = SEED_CUSTOMERS;

const GIFT_WRAPPING = SEED_PRODUCTS.find(
  (product) => product.name === 'Gift wrapping',
)?.id;

class ControlledPaymentGateway extends SimulatedPaymentGateway {
  charges: ChargeRequest[] = [];
  cancelled: string[] = [];
  beforeCharge: (() => Promise<void>) | undefined;

  override async charge(chargeRequest: ChargeRequest): Promise<ChargeResult> {
    this.charges.push(chargeRequest);
    await this.beforeCharge?.();
    return super.charge(chargeRequest);
  }

  override cancel(providerReference: string): Promise<void> {
    this.cancelled.push(providerReference);
    return Promise.resolve();
  }

  reset() {
    this.charges = [];
    this.cancelled = [];
    this.beforeCharge = undefined;
  }
}

const gateway = new ControlledPaymentGateway();

let testApp: Awaited<ReturnType<typeof createTestApp>> | undefined;

const app = () => {
  if (!testApp) throw new Error('The application was not set up');
  return testApp.app;
};

const database = () => app().get(DataSource);

const paymentSchema = z.strictObject({
  id: z.uuid(),
  method: z.enum(['card', 'fully_discounted']),
  status: z.enum(['processing', 'succeeded', 'failed']),
  amountMinor: z.int(),
  currency: z.string(),
  failureReason: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

const paymentResultSchema = z.strictObject({
  payment: paymentSchema,
  order: z.looseObject({
    id: z.uuid(),
    status: z.string(),
    paymentStatus: z.string(),
    totalMinor: z.int(),
    currency: z.string(),
  }),
});

const rejectionSchema = z.looseObject({
  statusCode: z.int(),
  code: z.string(),
  message: z.string(),
});

const placeOrder = async (email: string, couponCode?: string) => {
  const response = await request(app().getHttpServer())
    .post('/orders')
    .set('Idempotency-Key', randomUUID())
    .send({
      email,
      lines: [{ productId: GIFT_WRAPPING, quantity: 1 }],
      ...(couponCode === undefined ? {} : { couponCode }),
    })
    .expect(201);
  return z.object({ id: z.uuid(), totalMinor: z.int() }).parse(response.body);
};

const pay = (
  orderId: string,
  body: object = {},
  idempotencyKey: string = randomUUID(),
) =>
  request(app().getHttpServer())
    .post(`/orders/${orderId}/payments`)
    .set('Idempotency-Key', idempotencyKey)
    .send(body);

const paid = async (
  orderId: string,
  body: object = {},
  idempotencyKey?: string,
) =>
  paymentResultSchema.parse(
    (await pay(orderId, body, idempotencyKey).expect(201)).body,
  );

const rejected = async (orderId: string, status: number, body: object = {}) =>
  rejectionSchema.parse((await pay(orderId, body).expect(status)).body);

const expireNow = (orderId: string) =>
  database()
    .getRepository(Order)
    .update(orderId, { expiresAt: () => "now() - interval '1 second'" });

const completedOrdersOf = async (customerId: string) =>
  (await database().getRepository(Customer).findOneByOrFail({ id: customerId }))
    .completedOrdersCount;

beforeAll(async () => {
  testApp = await createTestApp((builder) =>
    builder.overrideProvider(PaymentGateway).useValue(gateway),
  );
  await seedDatabase(database());
});

beforeEach(() => {
  gateway.reset();
});

afterAll(async () => {
  await testApp?.close();
});

describe('POST /orders/:orderId/payments', () => {
  it('confirms the order, redeems its coupon, counts it and queues the email', async () => {
    const order = await placeOrder(ALICE.email, 'WELCOME10');
    const completedBefore = await completedOrdersOf(ALICE.id);

    const result = await paid(order.id, { simulatedOutcome: 'succeeded' });

    expect(result.payment).toMatchObject({
      method: 'card',
      status: 'succeeded',
      amountMinor: order.totalMinor,
      currency: 'GBP',
      failureReason: null,
    });
    expect(result.order).toMatchObject({
      id: order.id,
      status: 'confirmed',
      paymentStatus: 'paid',
    });
    expect(gateway.charges).toEqual([
      expect.objectContaining({
        amountMinor: order.totalMinor,
        currency: 'GBP',
      }),
    ]);
    const coupon = await database()
      .getRepository(DiscountCoupon)
      .findOneByOrFail({ customerId: ALICE.id, code: 'WELCOME10' });
    expect(coupon.redeemedAt).toBeInstanceOf(Date);
    expect(await completedOrdersOf(ALICE.id)).toBe(completedBefore + 1);
    expect(
      await database()
        .getRepository(EmailNotification)
        .findBy({ orderId: order.id }),
    ).toEqual([
      expect.objectContaining({
        type: 'order_confirmed',
        recipient: ALICE.email,
        status: 'pending',
      }),
    ]);
  });

  it('records a declined card and lets the customer try again', async () => {
    const order = await placeOrder(SEAN.email);

    const declined = await paid(order.id, { simulatedOutcome: 'failed' });

    expect(declined.payment).toMatchObject({
      status: 'failed',
      failureReason: 'card_declined',
    });
    expect(declined.order).toMatchObject({ paymentStatus: 'pending' });

    const accepted = await paid(order.id, { simulatedOutcome: 'succeeded' });

    expect(accepted.payment.status).toBe('succeeded');
    expect(accepted.order).toMatchObject({ paymentStatus: 'paid' });
    expect(
      await database().getRepository(Payment).countBy({ orderId: order.id }),
    ).toBe(2);
  });

  it('replays an attempt for a repeated key without charging again', async () => {
    const order = await placeOrder(OLIVIA.email);
    const key = randomUUID();
    const first = await paid(order.id, {}, key);

    const replay = await pay(order.id, {}, key).expect(200);

    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(paymentResultSchema.parse(replay.body)).toEqual(first);
    expect(gateway.charges).toHaveLength(1);

    const reused = rejectionSchema.parse(
      (await pay(order.id, { simulatedOutcome: 'failed' }, key).expect(422))
        .body,
    );
    expect(reused).toMatchObject({ code: 'idempotency_key_reused' });
  });

  it('refuses to pay an order twice', async () => {
    const order = await placeOrder(NIAMH.email);
    await paid(order.id);

    expect(await rejected(order.id, 409)).toMatchObject({
      code: 'order_not_payable',
      reason: 'paid',
    });
    expect(gateway.charges).toHaveLength(1);
  });

  it('refuses a payment after the 10 minutes, before the worker expires the order', async () => {
    const order = await placeOrder(SEAN.email);
    await expireNow(order.id);

    expect(await rejected(order.id, 409)).toMatchObject({
      code: 'order_not_payable',
      reason: 'expired',
    });
    expect(gateway.charges).toHaveLength(0);
    expect(
      await database().getRepository(Payment).countBy({ orderId: order.id }),
    ).toBe(0);
  });

  it('refuses a second payment while the first is with the provider', async () => {
    const order = await placeOrder(OLIVIA.email);
    let releaseCharge = () => {};
    const chargeReleased = new Promise<void>((resolve) => {
      releaseCharge = resolve;
    });
    let chargeStarted = () => {};
    const charging = new Promise<void>((resolve) => {
      chargeStarted = resolve;
    });
    gateway.beforeCharge = () => {
      chargeStarted();
      return chargeReleased;
    };

    const first = pay(order.id).then((response) => response);
    await charging;

    expect(await rejected(order.id, 409)).toMatchObject({
      code: 'payment_in_progress',
    });

    releaseCharge();
    const firstResponse = await first;
    expect(firstResponse.status).toBe(201);
    expect(paymentResultSchema.parse(firstResponse.body).payment.status).toBe(
      'succeeded',
    );
    expect(gateway.charges).toHaveLength(1);
  });

  it('cancels the charge when the order expires while the provider is charging', async () => {
    const order = await placeOrder(ALICE.email);
    gateway.beforeCharge = async () => {
      await expireNow(order.id);
    };
    const completedBefore = await completedOrdersOf(ALICE.id);

    const result = await paid(order.id);

    expect(result.payment).toMatchObject({
      status: 'failed',
      failureReason: 'order_not_payable',
    });
    expect(result.order).toMatchObject({ paymentStatus: 'pending' });
    expect(gateway.cancelled).toEqual([`simulated_${result.payment.id}`]);
    expect(await completedOrdersOf(ALICE.id)).toBe(completedBefore);
    expect(
      await database()
        .getRepository(EmailNotification)
        .countBy({ orderId: order.id }),
    ).toBe(0);
  });

  it('confirms a fully discounted order without calling the provider', async () => {
    const order = await placeOrder(ALICE.email, 'FREEORDER');
    expect(order.totalMinor).toBe(0);

    const result = await paid(order.id);

    expect(result.payment).toMatchObject({
      method: 'fully_discounted',
      status: 'succeeded',
      amountMinor: 0,
    });
    expect(result.order).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'paid',
    });
    expect(gateway.charges).toHaveLength(0);
  });

  it('answers 503 when the provider does not answer, and keeps the attempt open', async () => {
    const order = await placeOrder(NIAMH.email);
    gateway.beforeCharge = () => Promise.reject(new Error('timeout'));

    await pay(order.id).expect(503);

    expect(
      await database().getRepository(Payment).findBy({ orderId: order.id }),
    ).toEqual([expect.objectContaining({ status: 'processing' })]);
    gateway.beforeCharge = undefined;
    expect(await rejected(order.id, 409)).toMatchObject({
      code: 'payment_in_progress',
    });
  });

  it('answers 404 for an unknown order and 400 for invalid input', async () => {
    await pay(randomUUID()).expect(404);
    await pay('not-a-uuid').expect(400);

    const order = await placeOrder(SEAN.email);
    await pay(order.id, { simulatedOutcome: 'maybe' }).expect(400);
    await pay(order.id, { extra: true }).expect(400);
    await request(app().getHttpServer())
      .post(`/orders/${order.id}/payments`)
      .send({})
      .expect(400);
  });
});

import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource, In } from 'typeorm';
import { z } from 'zod';
import { Customer } from '@src/customers/customer.entity.js';
import { DiscountCoupon } from '@src/customers/discount-coupon.entity.js';
import { SEED_CUSTOMERS } from '@src/database/seed/data/customers.js';
import { SEED_PRODUCTS } from '@src/database/seed/data/products.js';
import { seedDatabase } from '@src/database/seed/seed.js';
import { EmailNotification } from '@src/notifications/email-notification.entity.js';
import { Order } from '@src/orders/order.entity.js';
import { PaymentExpiryJob } from '@src/payments/payment-expiry.job.js';
import { PaymentGateway } from '@src/payments/payment-gateway.js';
import { Product } from '@src/products/product.entity.js';
import { WORKER_BATCH_SIZE } from '@src/settings.js';
import { expireNow, insertOrder } from './support/orders.js';
import { ControlledPaymentGateway } from './support/payment-gateway.js';
import { createTestApp } from './support/test-app.js';

const [ALICE, SEAN, OLIVIA, NIAMH] = SEED_CUSTOMERS;

const productIdByName = (name: string) => {
  const product = SEED_PRODUCTS.find((candidate) => candidate.name === name);
  if (!product) throw new Error(`No seed product named ${name}`);
  return product.id;
};

const OFFICE_CHAIR = productIdByName('Ergonomic office chair');
const GIFT_WRAPPING = productIdByName('Gift wrapping');

const gateway = new ControlledPaymentGateway();

let testApp: Awaited<ReturnType<typeof createTestApp>> | undefined;

const app = () => {
  if (!testApp) throw new Error('The application was not set up');
  return testApp.app;
};

const database = () => app().get(DataSource);

const expiryJob = () => new PaymentExpiryJob(database());

type OrderLine = { productId: string; quantity: number };

const placeOrder = async (
  email: string,
  lines: OrderLine[],
  couponCode?: string,
) => {
  const response = await request(app().getHttpServer())
    .post('/orders')
    .set('Idempotency-Key', randomUUID())
    .send({
      email,
      lines,
      ...(couponCode === undefined ? {} : { couponCode }),
    })
    .expect(201);
  return z.object({ id: z.uuid() }).parse(response.body);
};

const pay = (orderId: string) =>
  request(app().getHttpServer())
    .post(`/orders/${orderId}/payments`)
    .set('Idempotency-Key', randomUUID())
    .send({});

const orderById = (id: string) =>
  database().getRepository(Order).findOneByOrFail({ id });

const stockOf = async (productId: string) =>
  (await database().getRepository(Product).findOneByOrFail({ id: productId }))
    .inStock;

const abandonedOrdersOf = async (customerId: string) =>
  (await database().getRepository(Customer).findOneByOrFail({ id: customerId }))
    .abandonedOrdersCount;

const emailTypesOf = async (orderId: string) =>
  (await database().getRepository(EmailNotification).findBy({ orderId })).map(
    (email) => email.type,
  );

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

describe('PaymentExpiryJob', () => {
  it('expires unpaid orders after their time and gives back stock and coupon', async () => {
    const chairStockBefore = await stockOf(OFFICE_CHAIR);
    const abandonedBefore = await abandonedOrdersOf(ALICE.id);
    const due = await placeOrder(
      ALICE.email,
      [{ productId: OFFICE_CHAIR, quantity: chairStockBefore + 1 }],
      'WELCOME10',
    );
    const notDue = await placeOrder(SEAN.email, [
      { productId: GIFT_WRAPPING, quantity: 1 },
    ]);
    expect(await stockOf(OFFICE_CHAIR)).toBe(-1);
    await expireNow(database(), due.id);

    await expiryJob().run();

    const expiredOrder = await orderById(due.id);
    expect(expiredOrder).toMatchObject({
      status: 'cancelled',
      paymentStatus: 'expired',
    });
    expect(expiredOrder.expiredAt).toBeInstanceOf(Date);
    expect(await stockOf(OFFICE_CHAIR)).toBe(chairStockBefore);
    expect(
      await database()
        .getRepository(DiscountCoupon)
        .findOneByOrFail({ customerId: ALICE.id, code: 'WELCOME10' }),
    ).toMatchObject({ reservedByOrderId: null, redeemedAt: null });
    expect(await abandonedOrdersOf(ALICE.id)).toBe(abandonedBefore + 1);
    expect(await emailTypesOf(due.id)).toEqual(['payment_expired']);

    expect(await orderById(notDue.id)).toMatchObject({
      paymentStatus: 'pending',
    });
    expect(await emailTypesOf(notDue.id)).toEqual([]);
  });

  it('lets the released coupon be used again and refuses to pay the expired order', async () => {
    const expired = await placeOrder(
      ALICE.email,
      [{ productId: GIFT_WRAPPING, quantity: 1 }],
      'FREEORDER',
    );
    await expireNow(database(), expired.id);
    await expiryJob().run();

    const response = await pay(expired.id).expect(409);
    expect(response.body).toMatchObject({
      code: 'order_not_payable',
      reason: 'expired',
    });
    await placeOrder(
      ALICE.email,
      [{ productId: GIFT_WRAPPING, quantity: 1 }],
      'FREEORDER',
    );
  });

  it('wins over a payment that is still with the provider, whose charge is then cancelled', async () => {
    const order = await placeOrder(OLIVIA.email, [
      { productId: GIFT_WRAPPING, quantity: 1 },
    ]);
    const abandonedBefore = await abandonedOrdersOf(OLIVIA.id);
    const { charging, release } = gateway.holdNextCharge();
    const payment = pay(order.id).then((response) => response);
    await charging;

    await expireNow(database(), order.id);
    await expiryJob().run();
    release();

    const response = await payment;
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      payment: { status: 'failed', failureReason: 'order_not_payable' },
      order: { status: 'cancelled', paymentStatus: 'expired' },
    });
    expect(gateway.cancelled).toHaveLength(1);
    expect(await abandonedOrdersOf(OLIVIA.id)).toBe(abandonedBefore + 1);
    expect(await emailTypesOf(order.id)).toEqual(['payment_expired']);
  });

  it('expires each order once when two workers run at the same time', async () => {
    const stockBefore = await stockOf(GIFT_WRAPPING);
    const abandonedBefore = await abandonedOrdersOf(NIAMH.id);
    const orders = await Promise.all(
      [1, 2, 3].map(() =>
        placeOrder(NIAMH.email, [{ productId: GIFT_WRAPPING, quantity: 2 }]),
      ),
    );
    await Promise.all(orders.map((order) => expireNow(database(), order.id)));

    await Promise.all([expiryJob().run(), expiryJob().run()]);

    expect(await stockOf(GIFT_WRAPPING)).toBe(stockBefore);
    expect(await abandonedOrdersOf(NIAMH.id)).toBe(abandonedBefore + 3);
    for (const order of orders) {
      expect(await emailTypesOf(order.id)).toEqual(['payment_expired']);
    }
  });

  it('keeps going until no due order is left, beyond one batch', async () => {
    const customer = await database()
      .getRepository(Customer)
      .findOneByOrFail({ id: SEAN.id });
    const orders = [];
    for (let i = 0; i <= WORKER_BATCH_SIZE; i += 1) {
      orders.push(
        await insertOrder(database(), customer, `backlog-${i}`, {
          status: 'awaiting_payment',
          paymentStatus: 'pending',
        }),
      );
    }

    await expiryJob().run();

    expect(
      await database()
        .getRepository(Order)
        .countBy({
          id: In(orders.map((order) => order.id)),
          paymentStatus: 'expired',
        }),
    ).toBe(WORKER_BATCH_SIZE + 1);
  });
});

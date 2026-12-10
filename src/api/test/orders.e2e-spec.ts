import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { SEED_CUSTOMERS } from '@src/database/seed/data/customers.js';
import { SEED_PRODUCTS } from '@src/database/seed/data/products.js';
import { seedDatabase } from '@src/database/seed/seed.js';
import { Product } from '@src/products/product.entity.js';
import { createTestApp } from './support/test-app.js';

const [ALICE, SEAN, OLIVIA] = SEED_CUSTOMERS;

const productIdByName = (name: string) => {
  const product = SEED_PRODUCTS.find((candidate) => candidate.name === name);
  if (!product) throw new Error(`No seed product named ${name}`);
  return product.id;
};

const OAK_TABLE = productIdByName('Oak dining table');
const OFFICE_CHAIR = productIdByName('Ergonomic office chair');
const STANDING_DESK = productIdByName('Standing desk');
const HEADPHONES = productIdByName('Wireless headphones');
const MONITOR = productIdByName('27-inch monitor');
const DOCKING_STATION = productIdByName('USB-C docking station');
const GIFT_WRAPPING = productIdByName('Gift wrapping');

let testApp: Awaited<ReturnType<typeof createTestApp>> | undefined;

const app = () => {
  if (!testApp) throw new Error('The application was not set up');
  return testApp.app;
};

const orderSchema = z.strictObject({
  id: z.uuid(),
  number: z.string().regex(/^FEN-\d{6}$/),
  status: z.string(),
  paymentStatus: z.string(),
  customer: z.strictObject({
    name: z.string(),
    email: z.string(),
    deliveryCountry: z.string(),
  }),
  currency: z.string(),
  vatRateBasisPoints: z.int(),
  coupon: z
    .strictObject({
      code: z.string(),
      discountPercentage: z.int(),
      category: z.string().nullable(),
    })
    .nullable(),
  lines: z.array(
    z.strictObject({
      productId: z.uuid(),
      productName: z.string(),
      productCategory: z.string().nullable(),
      quantity: z.int(),
      unitNetPriceMinor: z.int(),
      netAmountMinor: z.int(),
      discountAmountMinor: z.int(),
    }),
  ),
  netTotalMinor: z.int(),
  discountTotalMinor: z.int(),
  vatTotalMinor: z.int(),
  totalMinor: z.int(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});

const rejectionSchema = z.looseObject({
  statusCode: z.literal(422),
  code: z.string(),
  message: z.string(),
});

type OrderLine = { productId: string; quantity: number };

const placeOrderWithoutKey = (body: object) =>
  request(app().getHttpServer()).post('/orders').send(body);

const placeOrder = (body: object, idempotencyKey: string = randomUUID()) =>
  request(app().getHttpServer())
    .post('/orders')
    .set('Idempotency-Key', idempotencyKey)
    .send(body);

const sortedStatuses = (responses: { status: number }[]) =>
  responses
    .map((response) => response.status)
    .sort((left, right) => left - right);

const orderBody = (email: string, lines: OrderLine[], couponCode?: string) => ({
  email,
  lines,
  ...(couponCode === undefined ? {} : { couponCode }),
});

const placedOrder = async (body: object) =>
  orderSchema.parse((await placeOrder(body).expect(201)).body);

const rejection = async (body: object) =>
  rejectionSchema.parse((await placeOrder(body).expect(422)).body);

const stockOf = async (productId: string) =>
  (
    await app()
      .get(DataSource)
      .getRepository(Product)
      .findOneByOrFail({ id: productId })
  ).inStock;

beforeAll(async () => {
  testApp = await createTestApp();
  await seedDatabase(app().get(DataSource));
});

afterAll(async () => {
  await testApp?.close();
});

describe('POST /orders', () => {
  it('places an order, prices it with VAT and reserves the stock', async () => {
    const response = await placeOrder(
      orderBody(ALICE.email, [{ productId: OAK_TABLE, quantity: 1 }]),
    ).expect(201);
    const order = orderSchema.parse(response.body);

    expect(response.headers.location).toBe(`/orders/${order.id}`);
    expect(response.headers['idempotent-replayed']).toBeUndefined();
    expect(order).toMatchObject({
      status: 'awaiting_payment',
      paymentStatus: 'pending',
      customer: { email: ALICE.email, deliveryCountry: 'GB' },
      currency: 'GBP',
      vatRateBasisPoints: 2000,
      coupon: null,
      lines: [{ productId: OAK_TABLE, quantity: 1, unitNetPriceMinor: 49_900 }],
      netTotalMinor: 49_900,
      discountTotalMinor: 0,
      vatTotalMinor: 9_980,
      totalMinor: 59_880,
    });
    expect(await stockOf(OAK_TABLE)).toBe(4);
  });

  it('accepts the email in any case and merges repeated products', async () => {
    const order = await placedOrder(
      orderBody(`  ${ALICE.email.toUpperCase()} `, [
        { productId: GIFT_WRAPPING, quantity: 1 },
        { productId: GIFT_WRAPPING, quantity: 2 },
      ]),
    );

    expect(order.lines).toEqual([
      expect.objectContaining({ productId: GIFT_WRAPPING, quantity: 3 }),
    ]);
  });

  it('answers 400 for an invalid body or a missing idempotency key', async () => {
    const valid = orderBody(ALICE.email, [
      { productId: GIFT_WRAPPING, quantity: 1 },
    ]);

    await placeOrder({ ...valid, email: 'not-an-email' }).expect(400);
    await placeOrder({ ...valid, lines: [] }).expect(400);
    await placeOrder({ ...valid, extra: true }).expect(400);
    await placeOrderWithoutKey(valid).expect(400);
    await placeOrder(valid, '   ').expect(400);
  });

  it('rejects an unknown customer', async () => {
    expect(
      await rejection(
        orderBody('nobody@example.com', [
          { productId: GIFT_WRAPPING, quantity: 1 },
        ]),
      ),
    ).toMatchObject({ code: 'customer_not_found' });
  });

  it('rejects unknown products and products without a price in the currency', async () => {
    const unknownProductId = randomUUID();

    expect(
      await rejection(
        orderBody(ALICE.email, [{ productId: unknownProductId, quantity: 1 }]),
      ),
    ).toMatchObject({
      code: 'product_not_found',
      productIds: [unknownProductId],
    });
    expect(
      await rejection(
        orderBody(SEAN.email, [{ productId: DOCKING_STATION, quantity: 1 }]),
      ),
    ).toMatchObject({
      code: 'product_not_priced_in_currency',
      productIds: [DOCKING_STATION],
    });
  });

  it('rejects more than the stock unless the product may be backordered', async () => {
    expect(
      await rejection(
        orderBody(ALICE.email, [
          { productId: STANDING_DESK, quantity: 1 },
          { productId: GIFT_WRAPPING, quantity: 1 },
        ]),
      ),
    ).toMatchObject({
      code: 'insufficient_stock',
      products: [
        {
          productId: STANDING_DESK,
          productName: 'Standing desk',
          requested: 1,
          available: 0,
        },
      ],
    });
    expect(await stockOf(STANDING_DESK)).toBe(0);
    const giftWrappingBefore = await stockOf(GIFT_WRAPPING);

    await placedOrder(
      orderBody(ALICE.email, [{ productId: OFFICE_CHAIR, quantity: 3 }]),
    );

    expect(await stockOf(OFFICE_CHAIR)).toBe(-1);
    expect(await stockOf(GIFT_WRAPPING)).toBe(giftWrappingBefore);
  });

  it('replays an order for a repeated key and body, and rejects the key with another body', async () => {
    const key = randomUUID();
    const body = orderBody(ALICE.email, [
      { productId: HEADPHONES, quantity: 1 },
    ]);
    const first = orderSchema.parse(
      (await placeOrder(body, key).expect(201)).body,
    );
    const stockAfterFirst = await stockOf(HEADPHONES);

    const replay = await placeOrder(body, key).expect(200);

    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(replay.headers.location).toBe(`/orders/${first.id}`);
    expect(orderSchema.parse(replay.body)).toEqual(first);
    expect(await stockOf(HEADPHONES)).toBe(stockAfterFirst);

    const reused = rejectionSchema.parse(
      (
        await placeOrder(
          orderBody(ALICE.email, [{ productId: HEADPHONES, quantity: 2 }]),
          key,
        ).expect(422)
      ).body,
    );
    expect(reused).toMatchObject({ code: 'idempotency_key_reused' });
  });

  it('places one order for concurrent requests with the same key', async () => {
    const key = randomUUID();
    const body = orderBody(OLIVIA.email, [
      { productId: GIFT_WRAPPING, quantity: 1 },
    ]);

    const responses = await Promise.all([
      placeOrder(body, key),
      placeOrder(body, key),
    ]);

    expect(sortedStatuses(responses)).toEqual([200, 201]);
    const [first, second] = responses.map((response) =>
      orderSchema.parse(response.body),
    );
    expect(first).toEqual(second);
  });

  it('holds a coupon for one order and refuses it to the next', async () => {
    const order = await placedOrder(
      orderBody(
        ALICE.email,
        [{ productId: GIFT_WRAPPING, quantity: 1 }],
        'welcome10',
      ),
    );
    expect(order.coupon).toEqual({
      code: 'WELCOME10',
      discountPercentage: 10,
      category: null,
    });

    expect(
      await rejection(
        orderBody(
          ALICE.email,
          [{ productId: GIFT_WRAPPING, quantity: 1 }],
          'WELCOME10',
        ),
      ),
    ).toMatchObject({
      code: 'coupon_not_available',
      couponCode: 'WELCOME10',
      reason: 'reserved',
    });
  });

  it('rejects an expired, unknown or inapplicable coupon', async () => {
    const lines = [{ productId: HEADPHONES, quantity: 1 }];

    expect(
      await rejection(orderBody(ALICE.email, lines, 'SPRING15')),
    ).toMatchObject({ code: 'coupon_not_available', reason: 'expired' });
    expect(
      await rejection(orderBody(ALICE.email, lines, 'NOSUCHCODE')),
    ).toMatchObject({ code: 'coupon_not_found', couponCode: 'NOSUCHCODE' });
    expect(
      await rejection(orderBody(ALICE.email, lines, 'FURNITURE20')),
    ).toMatchObject({ code: 'coupon_not_applicable' });
  });

  it('sells the last unit to only one of two concurrent customers', async () => {
    const responses = await Promise.all(
      [ALICE, OLIVIA].map((customer) =>
        placeOrder(
          orderBody(customer.email, [{ productId: MONITOR, quantity: 1 }]),
        ),
      ),
    );

    expect(sortedStatuses(responses)).toEqual([201, 422]);
    const refused = responses.find((response) => response.status === 422);
    expect(rejectionSchema.parse(refused?.body)).toMatchObject({
      code: 'insufficient_stock',
    });
    expect(await stockOf(MONITOR)).toBe(0);
  });
});

describe('GET /orders/:id', () => {
  it('returns the order as it was placed', async () => {
    const placed = await placedOrder(
      orderBody(SEAN.email, [{ productId: HEADPHONES, quantity: 2 }]),
    );

    const response = await request(app().getHttpServer())
      .get(`/orders/${placed.id}`)
      .expect(200);

    expect(orderSchema.parse(response.body)).toEqual(placed);
  });

  it('answers 404 for an unknown order and 400 for an invalid id', async () => {
    await request(app().getHttpServer())
      .get(`/orders/${randomUUID()}`)
      .expect(404);
    await request(app().getHttpServer()).get('/orders/not-a-uuid').expect(400);
  });
});

import request from 'supertest';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { Customer } from '@src/customers/customer.entity.js';
import { DiscountCoupon } from '@src/customers/discount-coupon.entity.js';
import { SEED_CUSTOMERS } from '@src/database/seed/data/customers.js';
import { seedDatabase } from '@src/database/seed/seed.js';
import { insertOrder } from './support/orders.js';
import { createTestApp } from './support/test-app.js';

const ALICE = SEED_CUSTOMERS[0];

let testApp: Awaited<ReturnType<typeof createTestApp>> | undefined;

const app = () => {
  if (!testApp) throw new Error('The application was not set up');
  return testApp.app;
};

const customerSchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  deliveryCountry: z.string(),
  orderCurrency: z.string(),
  coupons: z.array(
    z.strictObject({
      code: z.string(),
      discountPercentage: z.int(),
      category: z.string().nullable(),
      status: z.string(),
    }),
  ),
});

const lookUp = (body: object) =>
  request(app().getHttpServer()).post('/customers/lookup').send(body);

const lookUpCustomer = async (email: string) => {
  const response = await lookUp({ email }).expect(200);
  return customerSchema.parse(response.body);
};

const statusesByCode = async (email: string) =>
  Object.fromEntries(
    (await lookUpCustomer(email)).coupons.map((coupon) => [
      coupon.code,
      coupon.status,
    ]),
  );

beforeAll(async () => {
  testApp = await createTestApp();
  await seedDatabase(app().get(DataSource));
});

afterAll(async () => {
  await testApp?.close();
});

describe('POST /customers/lookup', () => {
  it('returns the customer with their coupons by code', async () => {
    expect(await lookUpCustomer(ALICE.email)).toEqual({
      id: ALICE.id,
      name: 'Alice Smith',
      email: 'alice@example.com',
      deliveryCountry: 'GB',
      orderCurrency: 'GBP',
      coupons: [
        {
          code: 'FREEORDER',
          discountPercentage: 100,
          category: null,
          status: 'available',
        },
        {
          code: 'FURNITURE20',
          discountPercentage: 20,
          category: 'furniture',
          status: 'available',
        },
        {
          code: 'SPRING15',
          discountPercentage: 15,
          category: null,
          status: 'expired',
        },
        {
          code: 'WELCOME10',
          discountPercentage: 10,
          category: null,
          status: 'available',
        },
      ],
    });
  });

  it('ignores case and surrounding spaces in the email', async () => {
    expect((await lookUpCustomer('  Alice@Example.COM ')).id).toBe(ALICE.id);
  });

  it('returns a customer without coupons', async () => {
    expect((await lookUpCustomer('niamh@example.com')).coupons).toEqual([]);
  });

  it('shows coupons held by an order awaiting payment or used by a paid one', async () => {
    const dataSource = app().get(DataSource);
    const customer = await dataSource
      .getRepository(Customer)
      .findOneByOrFail({ id: ALICE.id });
    const coupons = dataSource.getRepository(DiscountCoupon);
    const awaitingPayment = await insertOrder(
      dataSource,
      customer,
      'holds-welcome',
      { status: 'awaiting_payment', paymentStatus: 'pending' },
    );
    const paid = await insertOrder(dataSource, customer, 'used-furniture', {
      status: 'confirmed',
      paymentStatus: 'paid',
    });
    await coupons.update(
      { customerId: ALICE.id, code: 'WELCOME10' },
      { reservedByOrderId: awaitingPayment.id },
    );
    await coupons.update(
      { customerId: ALICE.id, code: 'FURNITURE20' },
      { reservedByOrderId: paid.id, redeemedAt: new Date() },
    );

    expect(await statusesByCode(ALICE.email)).toEqual({
      FREEORDER: 'available',
      FURNITURE20: 'redeemed',
      SPRING15: 'expired',
      WELCOME10: 'reserved',
    });
  });

  it('answers 404 for an email no customer has', async () => {
    await lookUp({ email: 'nobody@example.com' }).expect(404);
  });

  it.each([
    ['an invalid email', { email: 'not-an-email' }],
    ['a missing email', {}],
    ['an unknown field', { email: ALICE.email, name: 'Alice' }],
  ])('answers 400 for %s', async (_case, body) => {
    await lookUp(body).expect(400);
  });
});

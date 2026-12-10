import { DataSource, QueryFailedError } from 'typeorm';
import { ProductPrice } from '@src/products/product-price.entity.js';
import { Product } from '@src/products/product.entity.js';
import { Customer } from '@src/customers/customer.entity.js';
import { DiscountCoupon } from '@src/customers/discount-coupon.entity.js';
import { createDataSourceOptions } from '@src/database/data-source.js';
import { SEED_CUSTOMERS } from '@src/database/seed/data/customers.js';
import { SEED_PRODUCTS } from '@src/database/seed/data/products.js';
import { seedDatabase } from '@src/database/seed/seed.js';
import { Order } from '@src/orders/order.entity.js';
import { Payment } from '@src/payments/payment.entity.js';
import { createTestDatabase } from './support/test-database.js';

const POSTGRES_ERROR = {
  uniqueViolation: '23505',
  checkViolation: '23514',
} as const;

let openDataSource: DataSource | undefined;
let testDatabase: Awaited<ReturnType<typeof createTestDatabase>> | undefined;

const database = () => {
  if (!openDataSource) throw new Error('The test database was not set up');
  return openDataSource;
};

beforeAll(async () => {
  testDatabase = await createTestDatabase();
  openDataSource = await new DataSource(
    createDataSourceOptions(testDatabase.url),
  ).initialize();
  await seedDatabase(openDataSource);
});

afterAll(async () => {
  await openDataSource?.destroy();
  await testDatabase?.drop();
});

const expectPostgresError = async (
  operation: Promise<unknown>,
  code: string,
) => {
  const error: unknown = await operation.catch((caught: unknown) => caught);
  if (!(error instanceof QueryFailedError)) {
    throw new Error(`Expected a database error, got ${String(error)}`);
  }
  const driverError: unknown = error.driverError;
  const errorCode =
    typeof driverError === 'object' &&
    driverError !== null &&
    'code' in driverError
      ? driverError.code
      : undefined;
  expect(errorCode).toBe(code);
};

const insertOrder = async (
  customer: Customer,
  idempotencyKey: string,
  statuses: Pick<Order, 'status' | 'paymentStatus'>,
) => {
  await database()
    .getRepository(Order)
    .insert({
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
  return database()
    .getRepository(Order)
    .findOneByOrFail({ customerId: customer.id, idempotencyKey });
};

describe('migrations', () => {
  it('match the entities', async () => {
    const pending = await database().driver.createSchemaBuilder().log();
    expect(pending.upQueries.map((query) => query.query)).toEqual([]);
  });
});

describe('initial data', () => {
  it('is all inserted, with prices only in the currencies a product has', async () => {
    expect(await database().getRepository(Customer).count()).toBe(
      SEED_CUSTOMERS.length,
    );
    expect(await database().getRepository(Product).count()).toBe(
      SEED_PRODUCTS.length,
    );
    expect(await database().getRepository(DiscountCoupon).count()).toBe(
      SEED_CUSTOMERS.flatMap((customer) => customer.discountCoupons).length,
    );
    const productWithoutEuroPrice = SEED_PRODUCTS.find(
      (product) => product.priceList.eurMinor === undefined,
    );
    const prices = await database()
      .getRepository(ProductPrice)
      .findBy({ productId: productWithoutEuroPrice?.id });
    expect(prices.map((price) => price.currency)).toEqual(['GBP']);
  });

  it('can be seeded again without resetting what orders changed', async () => {
    const product = SEED_PRODUCTS[0];
    await database()
      .getRepository(Product)
      .update({ id: product.id }, { inStock: -3 });

    await seedDatabase(database());

    expect(await database().getRepository(Product).count()).toBe(
      SEED_PRODUCTS.length,
    );
    const reloaded = await database()
      .getRepository(Product)
      .findOneByOrFail({ id: product.id });
    expect(reloaded.inStock).toBe(-3);
  });
});

describe('order constraints', () => {
  it('refuse an order status that does not match its payment status', async () => {
    const customer = await database()
      .getRepository(Customer)
      .findOneByOrFail({ id: SEED_CUSTOMERS[0].id });
    await expectPostgresError(
      insertOrder(customer, 'mismatched-statuses', {
        status: 'confirmed',
        paymentStatus: 'expired',
      }),
      POSTGRES_ERROR.checkViolation,
    );
  });

  it('refuse a second successful payment of the same order', async () => {
    const customer = await database()
      .getRepository(Customer)
      .findOneByOrFail({ id: SEED_CUSTOMERS[0].id });
    const order = await insertOrder(customer, 'paid-twice', {
      status: 'confirmed',
      paymentStatus: 'paid',
    });
    const payment = {
      orderId: order.id,
      method: 'card' as const,
      outcome: 'succeeded' as const,
      amountMinor: 1200,
      currency: customer.orderCurrency,
    };
    await database()
      .getRepository(Payment)
      .insert({ ...payment, outcome: 'failed' });
    await database().getRepository(Payment).insert(payment);

    await expectPostgresError(
      database().getRepository(Payment).insert(payment),
      POSTGRES_ERROR.uniqueViolation,
    );
  });

  it('give every order its own increasing number', async () => {
    const customer = await database()
      .getRepository(Customer)
      .findOneByOrFail({ id: SEED_CUSTOMERS[1].id });
    const first = await insertOrder(customer, 'numbered-first', {
      status: 'awaiting_payment',
      paymentStatus: 'pending',
    });
    const second = await insertOrder(customer, 'numbered-second', {
      status: 'awaiting_payment',
      paymentStatus: 'pending',
    });
    expect(second.number).toBeGreaterThan(first.number);
  });
});

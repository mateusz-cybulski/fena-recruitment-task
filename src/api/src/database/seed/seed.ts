import type { DataSource } from 'typeorm';
import { ProductPrice } from '@src/products/product-price.entity.js';
import { Product } from '@src/products/product.entity.js';
import { Customer } from '@src/customers/customer.entity.js';
import { DiscountCoupon } from '@src/customers/discount-coupon.entity.js';
import type { CurrencyCode } from '@src/settings.js';
import { SEED_CUSTOMERS } from './data/customers.js';
import { SEED_PRODUCTS } from './data/products.js';

// No upsert: the dev API seeds on every start, and must not reset stock or counters that orders changed.
export async function seedDatabase(dataSource: DataSource) {
  await dataSource.transaction(async (manager) => {
    await manager
      .createQueryBuilder()
      .insert()
      .into(Customer)
      .values(
        SEED_CUSTOMERS.map(
          ({ discountCoupons: _coupons, email, ...customer }) => ({
            ...customer,
            email: email.trim().toLowerCase(),
          }),
        ),
      )
      .orIgnore()
      .execute();

    await manager
      .createQueryBuilder()
      .insert()
      .into(DiscountCoupon)
      .values(
        SEED_CUSTOMERS.flatMap((customer) =>
          customer.discountCoupons.map((coupon) => ({
            ...coupon,
            code: coupon.code.trim().toUpperCase(),
            customerId: customer.id,
          })),
        ),
      )
      .orIgnore()
      .execute();

    await manager
      .createQueryBuilder()
      .insert()
      .into(Product)
      .values(
        SEED_PRODUCTS.map(({ priceList: _priceList, ...product }) => product),
      )
      .orIgnore()
      .execute();

    await manager
      .createQueryBuilder()
      .insert()
      .into(ProductPrice)
      .values(
        SEED_PRODUCTS.flatMap((product) => {
          const prices: {
            currency: CurrencyCode;
            netAmountMinor: number | undefined;
          }[] = [
            { currency: 'GBP', netAmountMinor: product.priceList.gbpMinor },
            { currency: 'EUR', netAmountMinor: product.priceList.eurMinor },
          ];
          return prices.flatMap(({ currency, netAmountMinor }) =>
            netAmountMinor === undefined
              ? []
              : [{ productId: product.id, currency, netAmountMinor }],
          );
        }),
      )
      .orIgnore()
      .execute();
  });
}

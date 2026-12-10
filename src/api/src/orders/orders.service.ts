import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In, IsNull, type EntityManager } from 'typeorm';
import { couponStatus } from '@src/customers/coupon-status.js';
import { Customer } from '@src/customers/customer.entity.js';
import { DiscountCoupon } from '@src/customers/discount-coupon.entity.js';
import { isUniqueViolation } from '@src/database/postgres-error.js';
import { Product } from '@src/products/product.entity.js';
import { PAYMENT_TIMEOUT } from '@src/settings.js';
import { OrderLine } from './order-line.entity.js';
import {
  OrderRejectedError,
  type OrderRejection,
  type ShortProduct,
} from './order-rejection.js';
import { hashOrderRequest, type PlaceOrderRequest } from './order-request.js';
import type { OrderDto } from './order.dto.js';
import { toOrderDto } from './order.mapper.js';
import { Order } from './order.entity.js';
import { priceOrder } from './pricing/price-order.js';
import type { PricedProduct, PricingFailure } from './pricing/pricing.types.js';

const IDEMPOTENCY_CONSTRAINT = 'order_customer_idempotency_key';

export type PlacedOrder = { order: OrderDto; replayed: boolean };

type OrderedProduct = { product: Product; quantity: number };

const toPricedProduct = (product: Product): PricedProduct => {
  if (!product.prices) {
    throw new Error(`Prices of product ${product.id} were not loaded`);
  }
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    netPricesMinor: Object.fromEntries(
      product.prices.map((price) => [price.currency, price.netAmountMinor]),
    ),
  };
};

const toRejection = (failure: PricingFailure): OrderRejection => {
  switch (failure.reason) {
    case 'product_not_priced_in_currency':
      return { code: failure.reason, productIds: failure.productIds };
    case 'coupon_not_applicable':
      return { code: failure.reason, couponCode: failure.couponCode };
    case 'amount_too_large':
      return { code: failure.reason };
  }
};

@Injectable()
export class OrdersService {
  constructor(private readonly dataSource: DataSource) {}

  async placeOrder(
    idempotencyKey: string,
    request: PlaceOrderRequest,
  ): Promise<PlacedOrder> {
    const requestHash = hashOrderRequest(request);
    try {
      return await this.dataSource.transaction((manager) =>
        this.placeInTransaction(manager, idempotencyKey, request, requestHash),
      );
    } catch (error) {
      if (!isUniqueViolation(error, IDEMPOTENCY_CONSTRAINT)) throw error;
      // A concurrent request with the same key committed first: answer with its order.
      return this.dataSource.transaction(async (manager) => {
        const customer = await this.findCustomer(manager, request.email);
        const existing = await this.findByKey(
          manager,
          customer.id,
          idempotencyKey,
        );
        if (!existing) throw error;
        return this.replay(existing, requestHash);
      });
    }
  }

  async findOne(id: string): Promise<OrderDto> {
    const order = await this.dataSource.getRepository(Order).findOne({
      where: { id },
      relations: { lines: true },
    });
    if (!order) throw new NotFoundException('No order has this id');
    return toOrderDto(order);
  }

  private async placeInTransaction(
    manager: EntityManager,
    idempotencyKey: string,
    request: PlaceOrderRequest,
    requestHash: string,
  ): Promise<PlacedOrder> {
    const customer = await this.findCustomer(manager, request.email);
    const existing = await this.findByKey(manager, customer.id, idempotencyKey);
    if (existing) return this.replay(existing, requestHash);

    const orderedProducts = await this.findProducts(manager, request);
    const coupon = await this.findAvailableCoupon(
      manager,
      customer.id,
      request.couponCode,
    );

    const result = priceOrder({
      deliveryCountry: customer.deliveryCountry,
      currency: customer.orderCurrency,
      lines: orderedProducts.map(({ product, quantity }) => ({
        product: toPricedProduct(product),
        quantity,
      })),
      coupon: coupon && {
        id: coupon.id,
        code: coupon.code,
        discountPercentage: coupon.discountPercentage,
        category: coupon.category,
      },
    });
    if (!result.ok) throw new OrderRejectedError(toRejection(result));
    const { pricing } = result;

    const orderId = randomUUID();
    await manager
      .createQueryBuilder()
      .insert()
      .into(Order)
      .values({
        id: orderId,
        customerId: customer.id,
        idempotencyKey,
        idempotencyRequestHash: requestHash,
        customerName: customer.name,
        customerEmail: customer.email,
        deliveryCountry: customer.deliveryCountry,
        currency: pricing.currency,
        vatRateBasisPoints: pricing.vatRateBasisPoints,
        discountCouponId: coupon?.id ?? null,
        couponCode: coupon?.code ?? null,
        couponDiscountPercentage: coupon?.discountPercentage ?? null,
        couponCategory: coupon?.category ?? null,
        netTotalMinor: pricing.netTotalMinor,
        discountTotalMinor: pricing.discountTotalMinor,
        vatTotalMinor: pricing.vatTotalMinor,
        totalMinor: pricing.totalMinor,
        // The database clock, so that every API instance counts the same 10 minutes.
        expiresAt: () =>
          `now() + interval '${PAYMENT_TIMEOUT.minutes} minutes'`,
      })
      .execute();
    await manager.insert(
      OrderLine,
      pricing.lines.map((line) => ({ orderId, ...line })),
    );

    await this.reserveStock(manager, orderedProducts);
    if (coupon) await this.holdCoupon(manager, coupon, orderId);

    const order = await manager.findOneOrFail(Order, {
      where: { id: orderId },
      relations: { lines: true },
    });
    return { order: toOrderDto(order), replayed: false };
  }

  private replay(order: Order, requestHash: string): PlacedOrder {
    if (order.idempotencyRequestHash !== requestHash) {
      throw new OrderRejectedError({ code: 'idempotency_key_reused' });
    }
    return { order: toOrderDto(order), replayed: true };
  }

  private async findCustomer(manager: EntityManager, email: string) {
    const customer = await manager.findOneBy(Customer, { email });
    if (!customer) {
      throw new OrderRejectedError({ code: 'customer_not_found' });
    }
    return customer;
  }

  private findByKey(
    manager: EntityManager,
    customerId: string,
    idempotencyKey: string,
  ) {
    return manager.findOne(Order, {
      where: { customerId, idempotencyKey },
      relations: { lines: true },
    });
  }

  private async findProducts(
    manager: EntityManager,
    request: PlaceOrderRequest,
  ): Promise<OrderedProduct[]> {
    const products = await manager.find(Product, {
      where: { id: In(request.lines.map((line) => line.productId)) },
      relations: { prices: true },
    });
    const byId = new Map(products.map((product) => [product.id, product]));
    const ordered: OrderedProduct[] = [];
    const missing: string[] = [];
    for (const { productId, quantity } of request.lines) {
      const product = byId.get(productId);
      if (product) ordered.push({ product, quantity });
      else missing.push(productId);
    }
    if (missing.length > 0) {
      throw new OrderRejectedError({
        code: 'product_not_found',
        productIds: missing,
      });
    }
    return ordered;
  }

  private async findAvailableCoupon(
    manager: EntityManager,
    customerId: string,
    couponCode: string | undefined,
  ): Promise<DiscountCoupon | null> {
    if (couponCode === undefined) return null;
    const coupon = await manager.findOneBy(DiscountCoupon, {
      customerId,
      code: couponCode,
    });
    if (!coupon) {
      throw new OrderRejectedError({ code: 'coupon_not_found', couponCode });
    }
    const status = couponStatus(coupon);
    if (status !== 'available') {
      throw new OrderRejectedError({
        code: 'coupon_not_available',
        couponCode,
        reason: status,
      });
    }
    return coupon;
  }

  // The lines come sorted by product id, so concurrent orders lock products in the same order.
  private async reserveStock(
    manager: EntityManager,
    orderedProducts: OrderedProduct[],
  ) {
    const shortLines: OrderedProduct[] = [];
    for (const line of orderedProducts) {
      const result = await manager
        .createQueryBuilder()
        .update(Product)
        .set({ inStock: () => 'in_stock - :quantity' })
        .where(
          'id = :productId AND (in_stock >= :quantity OR allow_selling_when_out_of_stock)',
          { productId: line.product.id, quantity: line.quantity },
        )
        .execute();
      if (!result.affected) shortLines.push(line);
    }
    if (shortLines.length === 0) return;

    const current = await manager.findBy(Product, {
      id: In(shortLines.map((line) => line.product.id)),
    });
    const stockById = new Map(
      current.map((product) => [product.id, product.inStock]),
    );
    const products: ShortProduct[] = shortLines.map(
      ({ product, quantity }) => ({
        productId: product.id,
        productName: product.name,
        requested: quantity,
        available: Math.max(stockById.get(product.id) ?? 0, 0),
      }),
    );
    throw new OrderRejectedError({ code: 'insufficient_stock', products });
  }

  private async holdCoupon(
    manager: EntityManager,
    coupon: DiscountCoupon,
    orderId: string,
  ) {
    const result = await manager.update(
      DiscountCoupon,
      {
        id: coupon.id,
        reservedByOrderId: IsNull(),
        redeemedAt: IsNull(),
        expired: false,
      },
      { reservedByOrderId: orderId },
    );
    if (result.affected) return;
    // Another order took the coupon between the check above and this update.
    const current = await manager.findOneByOrFail(DiscountCoupon, {
      id: coupon.id,
    });
    const status = couponStatus(current);
    throw new OrderRejectedError({
      code: 'coupon_not_available',
      couponCode: coupon.code,
      reason: status === 'available' ? 'reserved' : status,
    });
  }
}

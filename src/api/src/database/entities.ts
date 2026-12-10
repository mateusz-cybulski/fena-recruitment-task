import { Product } from '@src/products/product.entity.js';
import { ProductPrice } from '@src/products/product-price.entity.js';
import { Customer } from '@src/customers/customer.entity.js';
import { DiscountCoupon } from '@src/customers/discount-coupon.entity.js';
import { EmailNotification } from '@src/notifications/email-notification.entity.js';
import { OrderLine } from '@src/orders/order-line.entity.js';
import { Order } from '@src/orders/order.entity.js';
import { Payment } from '@src/payments/payment.entity.js';
import { Refund } from '@src/refunds/refund.entity.js';

export const ENTITY_CLASSES = [
  Customer,
  DiscountCoupon,
  Product,
  ProductPrice,
  Order,
  OrderLine,
  Payment,
  Refund,
  EmailNotification,
];

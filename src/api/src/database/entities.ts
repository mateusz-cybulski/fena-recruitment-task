import { Product } from '../catalog/product.entity.js';
import { ProductPrice } from '../catalog/product-price.entity.js';
import { Customer } from '../customers/customer.entity.js';
import { DiscountCoupon } from '../customers/discount-coupon.entity.js';
import { EmailNotification } from '../notifications/email-notification.entity.js';
import { OrderLine } from '../orders/order-line.entity.js';
import { Order } from '../orders/order.entity.js';
import { Payment } from '../payments/payment.entity.js';
import { Refund } from '../refunds/refund.entity.js';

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

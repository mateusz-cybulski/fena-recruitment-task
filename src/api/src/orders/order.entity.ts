import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import type { DiscountCoupon } from '#src/customers/discount-coupon.entity.js';
import { Customer } from '#src/customers/customer.entity.js';
import { columnIn } from '#src/database/check-constraint.js';
import {
  PRODUCT_CATEGORY_VALUES,
  SUPPORTED_COUNTRY_CODES,
  SUPPORTED_CURRENCY_CODES,
  type CountryCode,
  type CurrencyCode,
  type ProductCategory,
  TEXT_LIMIT,
} from '#src/settings.js';
import { OrderLine } from './order-line.entity.js';

export const ORDER_STATUS_VALUES = [
  'awaiting_payment',
  'confirmed',
  'cancelled',
  'refunded',
] as const;
export type OrderStatus = (typeof ORDER_STATUS_VALUES)[number];

export const PAYMENT_STATUS_VALUES = [
  'pending',
  'paid',
  'expired',
  'refund_pending',
  'refunded',
  'refund_failed',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUS_VALUES)[number];

@Entity()
@Unique('order_customer_idempotency_key', ['customerId', 'idempotencyKey'])
@Index('order_customer_created_at', ['customerId', 'createdAt'])
@Index('order_pending_payment_expires_at', ['expiresAt'], {
  where: `"payment_status" = 'pending'`,
})
@Check('order_status', columnIn('status', ORDER_STATUS_VALUES))
@Check(
  'order_payment_status',
  columnIn('payment_status', PAYMENT_STATUS_VALUES),
)
@Check(
  'order_status_matches_payment_status',
  `("status" = 'awaiting_payment' AND "payment_status" = 'pending')
    OR ("status" = 'confirmed' AND "payment_status" IN ('paid', 'refund_pending', 'refund_failed'))
    OR ("status" = 'cancelled' AND "payment_status" = 'expired')
    OR ("status" = 'refunded' AND "payment_status" = 'refunded')`,
)
@Check(
  'order_delivery_country',
  columnIn('delivery_country', SUPPORTED_COUNTRY_CODES),
)
@Check('order_currency', columnIn('currency', SUPPORTED_CURRENCY_CODES))
@Check('order_vat_rate', `"vat_rate_basis_points" >= 0`)
@Check(
  'order_coupon_category',
  `"coupon_category" IS NULL OR ${columnIn('coupon_category', PRODUCT_CATEGORY_VALUES)}`,
)
@Check(
  'order_amounts',
  `"net_total_minor" >= 0 AND "discount_total_minor" BETWEEN 0 AND "net_total_minor" AND "vat_total_minor" >= 0
    AND "total_minor" = "net_total_minor" - "discount_total_minor" + "vat_total_minor"`,
)
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'integer', unique: true })
  @Generated('increment')
  number: number;

  @Column({ type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'RESTRICT' })
  @JoinColumn()
  customer?: Relation<Customer>;

  @Column({ type: 'varchar', length: TEXT_LIMIT.idempotencyKey })
  idempotencyKey: string;

  @Column({ type: 'char', length: TEXT_LIMIT.sha256Hex })
  idempotencyRequestHash: string;

  @Column({
    type: 'varchar',
    length: TEXT_LIMIT.status,
    default: 'awaiting_payment',
  })
  status: OrderStatus;

  @Column({ type: 'varchar', length: TEXT_LIMIT.status, default: 'pending' })
  paymentStatus: PaymentStatus;

  @Column({ type: 'varchar', length: TEXT_LIMIT.personName })
  customerName: string;

  @Column({ type: 'varchar', length: TEXT_LIMIT.email })
  customerEmail: string;

  @Column({ type: 'varchar', length: TEXT_LIMIT.countryCode })
  deliveryCountry: CountryCode;

  @Column({ type: 'varchar', length: TEXT_LIMIT.currencyCode })
  currency: CurrencyCode;

  @Column({ type: 'integer' })
  vatRateBasisPoints: number;

  @Column({ type: 'uuid', nullable: true })
  discountCouponId: string | null;

  @ManyToOne('DiscountCoupon', { onDelete: 'RESTRICT' })
  @JoinColumn()
  discountCoupon?: Relation<DiscountCoupon>;

  @Column({ type: 'varchar', length: TEXT_LIMIT.couponCode, nullable: true })
  couponCode: string | null;

  @Column({ type: 'integer', nullable: true })
  couponDiscountPercentage: number | null;

  @Column({ type: 'varchar', length: TEXT_LIMIT.category, nullable: true })
  couponCategory: ProductCategory | null;

  @Column({ type: 'integer' })
  netTotalMinor: number;

  @Column({ type: 'integer' })
  discountTotalMinor: number;

  @Column({ type: 'integer' })
  vatTotalMinor: number;

  @Column({ type: 'integer' })
  totalMinor: number;

  @OneToMany(() => OrderLine, (line) => line.order)
  lines?: Relation<OrderLine[]>;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  expiredAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  refundRequestedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  refundedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

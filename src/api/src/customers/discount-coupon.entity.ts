import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { columnIn } from '@src/database/check-constraint.js';
import {
  PRODUCT_CATEGORY_VALUES,
  type ProductCategory,
  TEXT_LIMIT,
} from '@src/settings.js';
import type { Order } from '@src/orders/order.entity.js';
import { Customer } from './customer.entity.js';

@Entity()
@Unique('discount_coupon_customer_code', ['customerId', 'code'])
@Check('discount_coupon_code_normalized', `"code" = upper(btrim("code"))`)
@Check('discount_coupon_percentage', `"discount_percentage" BETWEEN 1 AND 100`)
@Check(
  'discount_coupon_category',
  `"category" IS NULL OR ${columnIn('category', PRODUCT_CATEGORY_VALUES)}`,
)
@Check(
  'discount_coupon_redeemed_by_order',
  `"redeemed_at" IS NULL OR "reserved_by_order_id" IS NOT NULL`,
)
export class DiscountCoupon {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, (customer) => customer.discountCoupons, {
    onDelete: 'CASCADE',
  })
  @JoinColumn()
  customer?: Relation<Customer>;

  @Column({ type: 'varchar', length: TEXT_LIMIT.couponCode })
  code: string;

  @Column({ type: 'boolean', default: false })
  expired: boolean;

  @Column({ type: 'integer' })
  discountPercentage: number;

  // Null: the coupon applies to the whole order.
  @Column({ type: 'varchar', length: TEXT_LIMIT.category, nullable: true })
  category: ProductCategory | null;

  @Column({ type: 'uuid', nullable: true })
  reservedByOrderId: string | null;

  @ManyToOne('Order', { onDelete: 'RESTRICT' })
  @JoinColumn()
  reservedByOrder?: Relation<Order>;

  @Column({ type: 'timestamptz', nullable: true })
  redeemedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

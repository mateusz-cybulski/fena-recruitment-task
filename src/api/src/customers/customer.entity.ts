import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { columnIn } from '@src/database/check-constraint.js';
import {
  SUPPORTED_COUNTRY_CODES,
  SUPPORTED_CURRENCY_CODES,
  type CountryCode,
  type CurrencyCode,
  TEXT_LIMIT,
} from '@src/settings.js';
import { DiscountCoupon } from './discount-coupon.entity.js';

@Entity()
@Check('customer_email_normalized', `"email" = lower(btrim("email"))`)
@Check(
  'customer_delivery_country',
  columnIn('delivery_country', SUPPORTED_COUNTRY_CODES),
)
@Check(
  'customer_order_currency',
  columnIn('order_currency', SUPPORTED_CURRENCY_CODES),
)
@Check(
  'customer_order_counts',
  `"completed_orders_count" >= 0 AND "abandoned_orders_count" >= 0`,
)
export class Customer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: TEXT_LIMIT.personName })
  name: string;

  @Column({ type: 'varchar', length: TEXT_LIMIT.email, unique: true })
  email: string;

  @Column({ type: 'varchar', length: TEXT_LIMIT.countryCode })
  deliveryCountry: CountryCode;

  @Column({ type: 'varchar', length: TEXT_LIMIT.currencyCode })
  orderCurrency: CurrencyCode;

  @Column({ type: 'integer', default: 0 })
  completedOrdersCount: number;

  @Column({ type: 'integer', default: 0 })
  abandonedOrdersCount: number;

  @OneToMany(() => DiscountCoupon, (coupon) => coupon.customer)
  discountCoupons?: Relation<DiscountCoupon[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

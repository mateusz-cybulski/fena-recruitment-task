import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { columnIn } from '#src/database/check-constraint.js';
import { Order } from '#src/orders/order.entity.js';
import {
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
  TEXT_LIMIT,
} from '#src/settings.js';

export const PAYMENT_METHOD_VALUES = ['card', 'fully_discounted'] as const;
export type PaymentMethod = (typeof PAYMENT_METHOD_VALUES)[number];

export const PAYMENT_OUTCOME_VALUES = ['succeeded', 'failed'] as const;
export type PaymentOutcome = (typeof PAYMENT_OUTCOME_VALUES)[number];

@Entity()
@Index('payment_one_success_per_order', ['orderId'], {
  unique: true,
  where: `"outcome" = 'succeeded'`,
})
@Check('payment_method', columnIn('method', PAYMENT_METHOD_VALUES))
@Check('payment_outcome', columnIn('outcome', PAYMENT_OUTCOME_VALUES))
@Check('payment_currency', columnIn('currency', SUPPORTED_CURRENCY_CODES))
@Check('payment_amount', `"amount_minor" >= 0`)
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'RESTRICT' })
  @JoinColumn()
  order?: Relation<Order>;

  @Column({ type: 'varchar', length: TEXT_LIMIT.status })
  method: PaymentMethod;

  @Column({ type: 'varchar', length: TEXT_LIMIT.status })
  outcome: PaymentOutcome;

  @Column({ type: 'integer' })
  amountMinor: number;

  @Column({ type: 'varchar', length: TEXT_LIMIT.currencyCode })
  currency: CurrencyCode;

  @Column({
    type: 'varchar',
    length: TEXT_LIMIT.providerReference,
    nullable: true,
  })
  providerReference: string | null;

  @Column({ type: 'varchar', length: TEXT_LIMIT.errorMessage, nullable: true })
  failureReason: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

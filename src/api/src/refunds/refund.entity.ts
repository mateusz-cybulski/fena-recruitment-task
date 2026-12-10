import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { columnIn } from '@src/database/check-constraint.js';
import { Order } from '@src/orders/order.entity.js';
import {
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
  TEXT_LIMIT,
} from '@src/settings.js';

export const REFUND_STATUS_VALUES = ['pending', 'succeeded', 'failed'] as const;
export type RefundStatus = (typeof REFUND_STATUS_VALUES)[number];

@Entity()
@Index('refund_pending_next_attempt_at', ['nextAttemptAt'], {
  where: `"status" = 'pending'`,
})
@Check('refund_status', columnIn('status', REFUND_STATUS_VALUES))
@Check('refund_currency', columnIn('currency', SUPPORTED_CURRENCY_CODES))
@Check('refund_amount', `"amount_minor" >= 0`)
@Check('refund_attempts', `"attempts" >= 0`)
export class Refund {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', unique: true })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'RESTRICT' })
  @JoinColumn()
  order?: Relation<Order>;

  @Column({ type: 'integer' })
  amountMinor: number;

  @Column({ type: 'varchar', length: TEXT_LIMIT.currencyCode })
  currency: CurrencyCode;

  @Column({ type: 'varchar', length: TEXT_LIMIT.status, default: 'pending' })
  status: RefundStatus;

  @Column({ type: 'integer', default: 0 })
  attempts: number;

  @Column({ type: 'timestamptz' })
  nextAttemptAt: Date;

  @Column({ type: 'varchar', length: TEXT_LIMIT.errorMessage, nullable: true })
  lastError: string | null;

  @Column({
    type: 'varchar',
    length: TEXT_LIMIT.providerReference,
    nullable: true,
  })
  providerReference: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

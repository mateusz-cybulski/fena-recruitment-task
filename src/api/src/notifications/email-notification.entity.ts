import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { TEXT_LIMIT } from '@src/settings.js';
import { columnIn } from '@src/database/check-constraint.js';
import { Order } from '@src/orders/order.entity.js';

export const EMAIL_TYPE_VALUES = [
  'order_confirmed',
  'payment_expired',
  'refund_completed',
] as const;
export type EmailType = (typeof EMAIL_TYPE_VALUES)[number];

export const EMAIL_STATUS_VALUES = ['pending', 'sent', 'failed'] as const;
export type EmailStatus = (typeof EMAIL_STATUS_VALUES)[number];

@Entity()
@Unique('email_notification_order_type', ['orderId', 'type'])
@Index('email_notification_pending_next_attempt_at', ['nextAttemptAt'], {
  where: `"status" = 'pending'`,
})
@Check('email_notification_type', columnIn('type', EMAIL_TYPE_VALUES))
@Check('email_notification_status', columnIn('status', EMAIL_STATUS_VALUES))
@Check('email_notification_attempts', `"attempts" >= 0`)
export class EmailNotification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'RESTRICT' })
  @JoinColumn()
  order?: Relation<Order>;

  @Column({ type: 'varchar', length: TEXT_LIMIT.status })
  type: EmailType;

  @Column({ type: 'varchar', length: TEXT_LIMIT.email })
  recipient: string;

  @Column({ type: 'varchar', length: TEXT_LIMIT.status, default: 'pending' })
  status: EmailStatus;

  @Column({ type: 'integer', default: 0 })
  attempts: number;

  @Column({ type: 'timestamptz' })
  nextAttemptAt: Date;

  @Column({ type: 'varchar', length: TEXT_LIMIT.errorMessage, nullable: true })
  lastError: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  sentAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

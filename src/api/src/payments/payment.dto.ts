import { ApiProperty } from '@nestjs/swagger';
import { OrderDto } from '@src/orders/order.dto.js';
import type { CurrencyCode } from '@src/settings.js';
import type { PaymentAttemptStatus, PaymentMethod } from './payment.entity.js';

export class PaymentDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  method: PaymentMethod;
  status: PaymentAttemptStatus;
  amountMinor: number;
  currency: CurrencyCode;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Why the attempt failed: card_declined, or order_not_payable when the order expired while the provider was charging',
  })
  failureReason: string | null;

  createdAt: Date;
}

export class PaymentResultDto {
  payment: PaymentDto;

  @ApiProperty({ type: OrderDto })
  order: OrderDto;
}

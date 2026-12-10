import {
  Body,
  Controller,
  Headers,
  HttpStatus,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import {
  IDEMPOTENCY_KEY_HEADER,
  parseIdempotencyKey,
} from '@src/idempotency/idempotency-key.js';
import { PaymentRejectedError, toHttpException } from './payment-rejection.js';
import { payOrderSchema, type PayOrderRequest } from './payment-request.js';
import { PaymentResultDto } from './payment.dto.js';
import { PaymentsService } from './payments.service.js';

@ApiTags('payments')
@Controller('orders/:orderId/payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post()
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description:
      'Created by the client once per payment attempt and sent again with every retry',
  })
  @ApiCreatedResponse({
    type: PaymentResultDto,
    description:
      'The attempt was recorded: `payment.status` says whether it succeeded or failed',
  })
  @ApiOkResponse({
    type: PaymentResultDto,
    description:
      'The same key and body were sent before: the earlier attempt, with Idempotent-Replayed: true',
  })
  @ApiBadRequestResponse({
    description: 'A missing Idempotency-Key or an invalid body',
  })
  @ApiNotFoundResponse({ description: 'No order has this id' })
  @ApiConflictResponse({
    description:
      'order_not_payable (paid, or past its 10 minutes) or payment_in_progress',
  })
  @ApiUnprocessableEntityResponse({
    description: 'idempotency_key_reused: the key came with a different body',
  })
  @ApiServiceUnavailableResponse({
    description: 'The payment provider did not answer',
  })
  async pay(
    @Param('orderId', { schema: z.uuid() }) orderId: string,
    @Headers(IDEMPOTENCY_KEY_HEADER) idempotencyKeyHeader: string | undefined,
    @Body({ schema: payOrderSchema }) body: PayOrderRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PaymentResultDto> {
    const idempotencyKey = parseIdempotencyKey(idempotencyKeyHeader);
    try {
      const { replayed, ...result } = await this.payments.pay(
        orderId,
        idempotencyKey,
        body,
      );
      response.status(replayed ? HttpStatus.OK : HttpStatus.CREATED);
      if (replayed) response.setHeader('Idempotent-Replayed', 'true');
      return result;
    } catch (error) {
      if (error instanceof PaymentRejectedError) {
        throw toHttpException(error.rejection);
      }
      throw error;
    }
  }
}

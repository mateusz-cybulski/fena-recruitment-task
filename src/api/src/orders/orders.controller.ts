import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpStatus,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import {
  OrderRejectedError,
  toUnprocessableEntity,
} from './order-rejection.js';
import {
  idempotencyKeySchema,
  placeOrderSchema,
  type PlaceOrderRequest,
} from './order-request.js';
import { OrderDto } from './order.dto.js';
import { OrdersService } from './orders.service.js';

const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';

@ApiTags('orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description:
      'Created by the client once per order and sent again with every retry',
  })
  @ApiCreatedResponse({ type: OrderDto, description: 'The order was placed' })
  @ApiOkResponse({
    type: OrderDto,
    description:
      'The same key and body were sent before: the existing order, with Idempotent-Replayed: true',
  })
  @ApiBadRequestResponse({
    description: 'A missing Idempotency-Key or an invalid body',
  })
  @ApiUnprocessableEntityResponse({
    description:
      'A business rule refused the order; `code` says which (customer_not_found, insufficient_stock, coupon_not_available, ...)',
  })
  async place(
    @Headers(IDEMPOTENCY_KEY_HEADER) idempotencyKeyHeader: string | undefined,
    @Body({ schema: placeOrderSchema }) body: PlaceOrderRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<OrderDto> {
    const idempotencyKey = idempotencyKeySchema.safeParse(idempotencyKeyHeader);
    if (!idempotencyKey.success) {
      throw new BadRequestException(
        'The Idempotency-Key header is required, up to 200 characters',
      );
    }
    try {
      const { order, replayed } = await this.orders.placeOrder(
        idempotencyKey.data,
        body,
      );
      response.status(replayed ? HttpStatus.OK : HttpStatus.CREATED);
      response.setHeader('Location', `/orders/${order.id}`);
      if (replayed) response.setHeader('Idempotent-Replayed', 'true');
      return order;
    } catch (error) {
      if (error instanceof OrderRejectedError) {
        throw toUnprocessableEntity(error.rejection);
      }
      throw error;
    }
  }

  @Get(':id')
  @ApiOkResponse({ type: OrderDto })
  @ApiNotFoundResponse({ description: 'No order has this id' })
  findOne(@Param('id', { schema: z.uuid() }) id: string): Promise<OrderDto> {
    return this.orders.findOne(id);
  }
}

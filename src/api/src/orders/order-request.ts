import { createHash } from 'node:crypto';
import { z } from 'zod';
import { customerEmailSchema } from '@src/customers/customer-email.schema.js';
import { ORDER_LIMIT, TEXT_LIMIT } from '@src/settings.js';

export type RequestedLine = { productId: string; quantity: number };

export function mergeLines(lines: RequestedLine[]): RequestedLine[] {
  const quantities = new Map<string, number>();
  for (const { productId, quantity } of lines) {
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  }
  return [...quantities]
    .map(([productId, quantity]) => ({ productId, quantity }))
    .sort((left, right) => left.productId.localeCompare(right.productId));
}

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(TEXT_LIMIT.idempotencyKey);

export const placeOrderSchema = z
  .strictObject({
    email: customerEmailSchema,
    lines: z
      .array(
        z.strictObject({
          productId: z.uuid(),
          quantity: z.int().min(1).max(ORDER_LIMIT.maximumQuantityPerLine),
        }),
      )
      .min(1)
      .max(ORDER_LIMIT.maximumLines),
    couponCode: z
      .string()
      .trim()
      .toUpperCase()
      .min(1)
      .max(TEXT_LIMIT.couponCode)
      .optional(),
  })
  .transform((request) => ({ ...request, lines: mergeLines(request.lines) }))
  .refine(
    (request) =>
      request.lines.every(
        (line) => line.quantity <= ORDER_LIMIT.maximumQuantityPerLine,
      ),
    {
      message: `A product can be ordered at most ${ORDER_LIMIT.maximumQuantityPerLine} times`,
      path: ['lines'],
    },
  );
export type PlaceOrderRequest = z.infer<typeof placeOrderSchema>;

// Lines are merged and sorted first, so the same order written differently has the same hash.
export function hashOrderRequest(request: PlaceOrderRequest): string {
  const canonical = JSON.stringify({
    email: request.email,
    lines: request.lines.map(({ productId, quantity }) => [
      productId,
      quantity,
    ]),
    couponCode: request.couponCode ?? null,
  });
  return createHash('sha256').update(canonical).digest('hex');
}

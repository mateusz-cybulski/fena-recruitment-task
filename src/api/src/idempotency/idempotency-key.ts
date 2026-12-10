import { createHash } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { TEXT_LIMIT } from '@src/settings.js';

export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(TEXT_LIMIT.idempotencyKey);

export function parseIdempotencyKey(header: string | undefined): string {
  const result = idempotencyKeySchema.safeParse(header);
  if (!result.success) {
    throw new BadRequestException(
      `The Idempotency-Key header is required, up to ${TEXT_LIMIT.idempotencyKey} characters`,
    );
  }
  return result.data;
}

export const hashRequest = (canonicalJson: string) =>
  createHash('sha256').update(canonicalJson).digest('hex');

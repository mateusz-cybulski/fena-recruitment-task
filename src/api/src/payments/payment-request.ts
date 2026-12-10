import { z } from 'zod';
import { hashRequest } from '@src/idempotency/idempotency-key.js';

export const SIMULATED_OUTCOME_VALUES = ['succeeded', 'failed'] as const;

export const payOrderSchema = z.strictObject({
  simulatedOutcome: z.enum(SIMULATED_OUTCOME_VALUES).default('succeeded'),
});
export type PayOrderRequest = z.infer<typeof payOrderSchema>;

export const hashPaymentRequest = (request: PayOrderRequest) =>
  hashRequest(JSON.stringify({ simulatedOutcome: request.simulatedOutcome }));

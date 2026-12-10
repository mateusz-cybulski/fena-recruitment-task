import type { CurrencyCode } from '@src/settings.js';

export type ChargeRequest = {
  idempotencyKey: string;
  amountMinor: number;
  currency: CurrencyCode;
  paymentMethodToken: string;
};

export type ChargeResult =
  | { status: 'succeeded'; providerReference: string }
  | { status: 'failed'; failureReason: string };

export abstract class PaymentGateway {
  abstract charge(request: ChargeRequest): Promise<ChargeResult>;
  abstract cancel(providerReference: string): Promise<void>;
}

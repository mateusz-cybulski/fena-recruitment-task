// Business constants of the orders module. Environment-specific configuration lives in environment.ts.

export const SUPPORTED_COUNTRY = ['GB', 'IE'] as const;
export type CountryCode = (typeof SUPPORTED_COUNTRY)[number];

export const SUPPORTED_CURRENCY = ['GBP', 'EUR'] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCY)[number];

// Standard VAT rates in basis points (1 bp = 0.01%), so tax is computed in integers.
export const VAT_RATE_BASIS_POINTS: Record<CountryCode, number> = {
  GB: 2000,
  IE: 2300,
} as const;

export const PAYMENT_TIMEOUT = {
  minutes: 10,
} as const;

// Statutory cooling-off period; by law it runs from delivery, here from payment (see README).
export const REFUND_WINDOW_DAYS: Record<CountryCode, number> = {
  GB: 14,
  IE: 14,
} as const;

export const ORDER_LIMIT = {
  maximumQuantityPerLine: 100,
  maximumLines: 50,
} as const;

export const ORDER_NUMBER_FORMAT = {
  prefix: 'FEN-',
  digits: 6,
} as const;

export const EMAIL_RETRY = {
  maximumAttempts: 5,
  firstDelaySeconds: 30,
  delayMultiplier: 4,
} as const;

export const REFUND_RETRY = {
  maximumAttempts: 5,
  firstDelaySeconds: 30,
  delayMultiplier: 4,
} as const;

export const WORKER_POLL_INTERVAL_MILLISECONDS = {
  paymentExpiry: 5_000,
  emails: 2_000,
  refunds: 2_000,
} as const;

export const WORKER_BATCH_SIZE = 20;

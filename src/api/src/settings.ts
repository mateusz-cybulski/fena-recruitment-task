export const SUPPORTED_COUNTRY_CODES = ['GB', 'IE'] as const;
export type CountryCode = (typeof SUPPORTED_COUNTRY_CODES)[number];

export const SUPPORTED_CURRENCY_CODES = ['GBP', 'EUR'] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCY_CODES)[number];

export const TEXT_LIMIT = {
  countryCode: 2,
  currencyCode: 3,
  personName: 200,
  email: 320,
  productName: 200,
  productDescription: 500,
  category: 50,
  couponCode: 50,
  status: 30,
  idempotencyKey: 200,
  sha256Hex: 64,
  providerReference: 200,
  errorMessage: 500,
} as const;

export const PRODUCT_CATEGORY_VALUES = ['furniture', 'electronics'] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORY_VALUES)[number];

export const VAT_RATE_BASIS_POINTS: Record<CountryCode, number> = {
  GB: 2000,
  IE: 2300,
} as const;

// Amounts are stored in PostgreSQL integer columns.
export const AMOUNT_LIMIT = {
  maximumMinor: 2_147_483_647,
} as const;

export const PAYMENT_TIMEOUT = {
  minutes: 10,
} as const;

// By law the window runs from delivery; without a shipping module it runs from payment here.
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

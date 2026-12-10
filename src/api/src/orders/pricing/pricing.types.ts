import type {
  CountryCode,
  CurrencyCode,
  ProductCategory,
} from '../../settings.js';

export type PricedProduct = {
  id: string;
  name: string;
  category: ProductCategory | null;
  netPricesMinor: Partial<Record<CurrencyCode, number>>;
};

export type AppliedCoupon = {
  id: string;
  code: string;
  discountPercentage: number;
  category: ProductCategory | null;
};

export type PricingRequest = {
  deliveryCountry: CountryCode;
  currency: CurrencyCode;
  lines: { product: PricedProduct; quantity: number }[];
  coupon: AppliedCoupon | null;
};

export type PricedLine = {
  productId: string;
  productName: string;
  productCategory: ProductCategory | null;
  quantity: number;
  unitNetPriceMinor: number;
  netAmountMinor: number;
  discountAmountMinor: number;
};

export type OrderPricing = {
  currency: CurrencyCode;
  vatRateBasisPoints: number;
  coupon: AppliedCoupon | null;
  lines: PricedLine[];
  netTotalMinor: number;
  discountTotalMinor: number;
  vatTotalMinor: number;
  totalMinor: number;
};

export type PricingFailure =
  | { reason: 'product_not_priced_in_currency'; productIds: string[] }
  | { reason: 'coupon_not_applicable'; couponCode: string }
  | { reason: 'amount_too_large' };

export type PricingResult =
  { ok: true; pricing: OrderPricing } | ({ ok: false } & PricingFailure);

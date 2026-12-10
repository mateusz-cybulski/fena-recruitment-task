import { divideRoundingHalfUp, percentageOf } from '../../money/rounding.js';
import { AMOUNT_LIMIT, VAT_RATE_BASIS_POINTS } from '../../settings.js';
import type {
  AppliedCoupon,
  PricedLine,
  PricingRequest,
  PricingResult,
} from './pricing.types.js';

const BASIS_POINTS_IN_WHOLE = 10_000;

const isEligible = (line: PricedLine, coupon: AppliedCoupon) =>
  coupon.category === null || line.productCategory === coupon.category;

export function priceOrder(request: PricingRequest): PricingResult {
  const { currency, coupon } = request;

  const undiscountedLines: PricedLine[] = [];
  const unpricedProductIds: string[] = [];
  for (const { product, quantity } of request.lines) {
    const unitNetPriceMinor = product.netPricesMinor[currency];
    if (unitNetPriceMinor === undefined) {
      unpricedProductIds.push(product.id);
      continue;
    }
    undiscountedLines.push({
      productId: product.id,
      productName: product.name,
      productCategory: product.category,
      quantity,
      unitNetPriceMinor,
      netAmountMinor: unitNetPriceMinor * quantity,
      discountAmountMinor: 0,
    });
  }
  if (unpricedProductIds.length > 0) {
    return {
      ok: false,
      reason: 'product_not_priced_in_currency',
      productIds: unpricedProductIds,
    };
  }

  if (coupon && !undiscountedLines.some((line) => isEligible(line, coupon))) {
    return {
      ok: false,
      reason: 'coupon_not_applicable',
      couponCode: coupon.code,
    };
  }

  const lines = undiscountedLines.map((line) => ({
    ...line,
    discountAmountMinor:
      coupon && isEligible(line, coupon)
        ? percentageOf(line.netAmountMinor, coupon.discountPercentage)
        : 0,
  }));

  const netTotalMinor = lines.reduce(
    (sum, line) => sum + line.netAmountMinor,
    0,
  );
  const discountTotalMinor = lines.reduce(
    (sum, line) => sum + line.discountAmountMinor,
    0,
  );
  const vatRateBasisPoints = VAT_RATE_BASIS_POINTS[request.deliveryCountry];
  const vatTotalMinor = divideRoundingHalfUp(
    (netTotalMinor - discountTotalMinor) * vatRateBasisPoints,
    BASIS_POINTS_IN_WHOLE,
  );
  const totalMinor = netTotalMinor - discountTotalMinor + vatTotalMinor;

  if (Math.max(netTotalMinor, totalMinor) > AMOUNT_LIMIT.maximumMinor) {
    return { ok: false, reason: 'amount_too_large' };
  }

  return {
    ok: true,
    pricing: {
      currency,
      vatRateBasisPoints,
      coupon,
      lines,
      netTotalMinor,
      discountTotalMinor,
      vatTotalMinor,
      totalMinor,
    },
  };
}

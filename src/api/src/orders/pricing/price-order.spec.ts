import type { CurrencyCode } from '../../settings.js';
import { priceOrder } from './price-order.js';
import type {
  AppliedCoupon,
  PricedProduct,
  PricingRequest,
} from './pricing.types.js';

const CHAIR: PricedProduct = {
  id: 'chair',
  name: 'Ergonomic office chair',
  category: 'furniture',
  netPricesMinor: { GBP: 18_900, EUR: 21_900 },
};
const HEADPHONES: PricedProduct = {
  id: 'headphones',
  name: 'Wireless headphones',
  category: 'electronics',
  netPricesMinor: { GBP: 7_999, EUR: 9_299 },
};
const GIFT_WRAPPING: PricedProduct = {
  id: 'gift-wrapping',
  name: 'Gift wrapping',
  category: null,
  netPricesMinor: { GBP: 499, EUR: 599 },
};
const DOCKING_STATION: PricedProduct = {
  id: 'docking-station',
  name: 'USB-C docking station',
  category: 'electronics',
  netPricesMinor: { GBP: 8_999 },
};

const productPriced = (
  netPriceMinor: number,
  currency: CurrencyCode = 'GBP',
): PricedProduct => ({
  id: `priced-${netPriceMinor}`,
  name: 'Test product',
  category: null,
  netPricesMinor: { [currency]: netPriceMinor },
});

const coupon = (
  discountPercentage: number,
  category: AppliedCoupon['category'] = null,
): AppliedCoupon => ({
  id: 'coupon',
  code: 'TEST',
  discountPercentage,
  category,
});

const request = (overrides: Partial<PricingRequest>): PricingRequest => ({
  deliveryCountry: 'GB',
  currency: 'GBP',
  lines: [],
  coupon: null,
  ...overrides,
});

const pricingOf = (pricingRequest: PricingRequest) => {
  const result = priceOrder(pricingRequest);
  if (!result.ok) {
    throw new Error(`Expected a price, got ${result.reason}`);
  }
  return result.pricing;
};

const totalsOf = (pricingRequest: PricingRequest) => {
  const pricing = pricingOf(pricingRequest);
  return {
    net: pricing.netTotalMinor,
    discount: pricing.discountTotalMinor,
    vat: pricing.vatTotalMinor,
    total: pricing.totalMinor,
  };
};

describe('priceOrder', () => {
  describe('VAT of the delivery country', () => {
    it('charges 20% in the United Kingdom', () => {
      // 2 × 18 900 + 7 999 = 45 799; VAT 9 159.8 rounds to 9 160.
      const pricingRequest = request({
        lines: [
          { product: CHAIR, quantity: 2 },
          { product: HEADPHONES, quantity: 1 },
        ],
      });
      const pricing = pricingOf(pricingRequest);
      expect(pricing.vatRateBasisPoints).toBe(2000);
      expect(pricing.lines.map((line) => line.netAmountMinor)).toEqual([
        37_800, 7_999,
      ]);
      expect(totalsOf(pricingRequest)).toEqual({
        net: 45_799,
        discount: 0,
        vat: 9_160,
        total: 54_959,
      });
    });

    it('charges 23% in Ireland', () => {
      const pricing = pricingOf(
        request({
          deliveryCountry: 'IE',
          currency: 'EUR',
          lines: [{ product: CHAIR, quantity: 1 }],
        }),
      );
      expect(pricing.vatRateBasisPoints).toBe(2300);
      expect(pricing.vatTotalMinor).toBe(5_037);
      expect(pricing.totalMinor).toBe(26_937);
    });

    it('follows the delivery country, not the currency', () => {
      const pricing = pricingOf(
        request({
          deliveryCountry: 'GB',
          currency: 'EUR',
          lines: [{ product: CHAIR, quantity: 1 }],
        }),
      );
      expect(pricing.currency).toBe('EUR');
      expect(pricing.lines[0]?.unitNetPriceMinor).toBe(21_900);
      expect(pricing.vatRateBasisPoints).toBe(2000);
      expect(pricing.vatTotalMinor).toBe(4_380);
    });

    it('is charged once on the order total, not per line', () => {
      // Per line: 0.6 + 0.6 would round to 1 + 1; on the total 1.2 rounds to 1.
      expect(
        totalsOf(
          request({
            lines: [
              { product: productPriced(3), quantity: 1 },
              { product: { ...productPriced(3), id: 'other' }, quantity: 1 },
            ],
          }),
        ).vat,
      ).toBe(1);
    });
  });

  describe('coupons', () => {
    it('without a category discount every line', () => {
      // 10% of 18 900 = 1 890 and of 499 = 49.9 → 50; VAT on 17 459 = 3 491.8 → 3 492.
      const pricing = pricingOf(
        request({
          lines: [
            { product: CHAIR, quantity: 1 },
            { product: GIFT_WRAPPING, quantity: 1 },
          ],
          coupon: coupon(10),
        }),
      );
      expect(pricing.lines.map((line) => line.discountAmountMinor)).toEqual([
        1_890, 50,
      ]);
      expect(pricing.discountTotalMinor).toBe(1_940);
      expect(pricing.vatTotalMinor).toBe(3_492);
      expect(pricing.totalMinor).toBe(20_951);
    });

    it('with a category discount only the lines of that category', () => {
      // 20% of 18 900 = 3 780; VAT on 26 899 − 3 780 = 23 119 is 4 623.8 → 4 624.
      const pricing = pricingOf(
        request({
          lines: [
            { product: CHAIR, quantity: 1 },
            { product: HEADPHONES, quantity: 1 },
          ],
          coupon: coupon(20, 'furniture'),
        }),
      );
      expect(pricing.lines.map((line) => line.discountAmountMinor)).toEqual([
        3_780, 0,
      ]);
      expect(pricing.totalMinor).toBe(27_743);
    });

    it('with a category the order does not contain are refused', () => {
      expect(
        priceOrder(
          request({
            lines: [{ product: CHAIR, quantity: 1 }],
            coupon: coupon(15, 'electronics'),
          }),
        ),
      ).toEqual({
        ok: false,
        reason: 'coupon_not_applicable',
        couponCode: 'TEST',
      });
    });

    it('of 100% make the order free, with no VAT', () => {
      expect(
        totalsOf(
          request({
            lines: [{ product: CHAIR, quantity: 1 }],
            coupon: coupon(100),
          }),
        ),
      ).toEqual({ net: 18_900, discount: 18_900, vat: 0, total: 0 });
    });
  });

  describe('rounding', () => {
    it('rounds a discount of half a minor unit up', () => {
      // 10% of 15 = 1.5 → 2; VAT on 13 = 2.6 → 3.
      expect(
        totalsOf(
          request({
            lines: [{ product: productPriced(15), quantity: 1 }],
            coupon: coupon(10),
          }),
        ),
      ).toEqual({ net: 15, discount: 2, vat: 3, total: 16 });
    });

    it('rounds VAT of half a minor unit up', () => {
      // 23% of 50 = 11.5 → 12.
      expect(
        totalsOf(
          request({
            deliveryCountry: 'IE',
            currency: 'EUR',
            lines: [{ product: productPriced(50, 'EUR'), quantity: 1 }],
          }),
        ).vat,
      ).toBe(12);
    });
  });

  describe('refuses', () => {
    it('products without a price in the order currency, naming them', () => {
      expect(
        priceOrder(
          request({
            deliveryCountry: 'IE',
            currency: 'EUR',
            lines: [
              { product: CHAIR, quantity: 1 },
              { product: DOCKING_STATION, quantity: 1 },
            ],
          }),
        ),
      ).toEqual({
        ok: false,
        reason: 'product_not_priced_in_currency',
        productIds: ['docking-station'],
      });
    });

    it('a net total beyond what the database stores', () => {
      expect(
        priceOrder(
          request({
            lines: [{ product: productPriced(2_000_000_000), quantity: 2 }],
          }),
        ),
      ).toEqual({ ok: false, reason: 'amount_too_large' });
    });

    it('a total that VAT takes beyond what the database stores', () => {
      expect(
        priceOrder(
          request({
            lines: [{ product: productPriced(2_000_000_000), quantity: 1 }],
          }),
        ),
      ).toEqual({ ok: false, reason: 'amount_too_large' });
    });
  });
});

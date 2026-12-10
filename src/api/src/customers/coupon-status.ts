import type { DiscountCoupon } from './discount-coupon.entity.js';

export const COUPON_STATUS_VALUES = [
  'available',
  'reserved',
  'redeemed',
  'expired',
] as const;
export type CouponStatus = (typeof COUPON_STATUS_VALUES)[number];

export function couponStatus(
  coupon: Pick<DiscountCoupon, 'expired' | 'reservedByOrderId' | 'redeemedAt'>,
): CouponStatus {
  if (coupon.redeemedAt) return 'redeemed';
  // A held coupon stays valid for its order even if it expires meanwhile.
  if (coupon.reservedByOrderId) return 'reserved';
  if (coupon.expired) return 'expired';
  return 'available';
}

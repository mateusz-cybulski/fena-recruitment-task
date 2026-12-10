import { couponStatus } from './coupon-status.js';

const FREE_COUPON = {
  expired: false,
  reservedByOrderId: null,
  redeemedAt: null,
};
const ORDER_ID = '1f0c3b8e-8d7e-4a43-9a52-1d0f0b7b2a10';

describe('couponStatus', () => {
  it('is available when nothing holds it', () => {
    expect(couponStatus(FREE_COUPON)).toBe('available');
  });

  it('is expired when the customer can no longer use it', () => {
    expect(couponStatus({ ...FREE_COUPON, expired: true })).toBe('expired');
  });

  it('is reserved while an order awaiting payment holds it', () => {
    expect(couponStatus({ ...FREE_COUPON, reservedByOrderId: ORDER_ID })).toBe(
      'reserved',
    );
  });

  it('stays reserved for its order after it expires', () => {
    expect(
      couponStatus({
        ...FREE_COUPON,
        expired: true,
        reservedByOrderId: ORDER_ID,
      }),
    ).toBe('reserved');
  });

  it('is redeemed once its order is paid, expired or not', () => {
    expect(
      couponStatus({
        expired: true,
        reservedByOrderId: ORDER_ID,
        redeemedAt: new Date(),
      }),
    ).toBe('redeemed');
  });
});

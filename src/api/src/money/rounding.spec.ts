import { AMOUNT_LIMIT } from '#src/settings.js';
import { divideRoundingHalfUp, percentageOf } from './rounding.js';

describe('divideRoundingHalfUp', () => {
  it.each([
    [10, 4, 3],
    [9, 4, 2],
    [11, 4, 3],
    [8, 4, 2],
    [0, 7, 0],
  ])('%i / %i rounds to %i', (numerator, denominator, expected) => {
    expect(divideRoundingHalfUp(numerator, denominator)).toBe(expected);
  });

  describe('at the largest amounts an order can hold', () => {
    const irishVatOf = (amountMinor: number) =>
      divideRoundingHalfUp(amountMinor * 2300, 10_000);

    it('rounds half a minor unit up', () => {
      expect(irishVatOf(2_147_483_550)).toBe(493_921_217);
    });

    it('rounds less than half a minor unit down', () => {
      expect(irishVatOf(2_147_483_563)).toBe(493_921_219);
    });

    it('prices the maximum amount', () => {
      expect(irishVatOf(AMOUNT_LIMIT.maximumMinor)).toBe(493_921_239);
      expect(percentageOf(AMOUNT_LIMIT.maximumMinor, 15)).toBe(322_122_547);
    });
  });
});

describe('percentageOf', () => {
  it('rounds half a minor unit up', () => {
    expect(percentageOf(15, 10)).toBe(2);
  });

  it('rounds less than half down', () => {
    expect(percentageOf(14, 10)).toBe(1);
  });

  it('returns the whole amount at 100%', () => {
    expect(percentageOf(18_900, 100)).toBe(18_900);
  });
});

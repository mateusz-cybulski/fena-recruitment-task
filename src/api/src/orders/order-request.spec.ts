import {
  hashOrderRequest,
  mergeLines,
  placeOrderSchema,
} from './order-request.js';
import { formatOrderNumber } from './order-number.js';

const CHAIR = '4013b5b5-8001-4f61-8325-ee1850460a22';
const TABLE = '7a334708-4318-4059-b604-8d543ce95a77';

describe('mergeLines', () => {
  it('adds up the quantities of a product listed twice', () => {
    expect(
      mergeLines([
        { productId: TABLE, quantity: 1 },
        { productId: CHAIR, quantity: 2 },
        { productId: TABLE, quantity: 3 },
      ]),
    ).toEqual([
      { productId: CHAIR, quantity: 2 },
      { productId: TABLE, quantity: 4 },
    ]);
  });
});

describe('placeOrderSchema', () => {
  const parse = (body: unknown) => placeOrderSchema.safeParse(body);

  it('normalizes the email and the coupon code', () => {
    const result = parse({
      email: ' Alice@Example.com ',
      lines: [{ productId: CHAIR, quantity: 1 }],
      couponCode: ' welcome10 ',
    });
    expect(result.success && result.data).toEqual({
      email: 'alice@example.com',
      lines: [{ productId: CHAIR, quantity: 1 }],
      couponCode: 'WELCOME10',
    });
  });

  it('refuses a product whose merged quantity exceeds the limit', () => {
    expect(
      parse({
        email: 'alice@example.com',
        lines: [
          { productId: CHAIR, quantity: 60 },
          { productId: CHAIR, quantity: 41 },
        ],
      }).success,
    ).toBe(false);
  });

  it.each([
    ['no lines', { email: 'alice@example.com', lines: [] }],
    [
      'a zero quantity',
      {
        email: 'alice@example.com',
        lines: [{ productId: CHAIR, quantity: 0 }],
      },
    ],
    [
      'a fractional quantity',
      {
        email: 'alice@example.com',
        lines: [{ productId: CHAIR, quantity: 1.5 }],
      },
    ],
    [
      'a product id that is not a UUID',
      {
        email: 'alice@example.com',
        lines: [{ productId: 'chair', quantity: 1 }],
      },
    ],
  ])('refuses %s', (_case, body) => {
    expect(parse(body).success).toBe(false);
  });
});

describe('hashOrderRequest', () => {
  const request = (lines: { productId: string; quantity: number }[]) =>
    placeOrderSchema.parse({ email: 'alice@example.com', lines });

  it('is the same for the same order written differently', () => {
    expect(
      hashOrderRequest(
        request([
          { productId: TABLE, quantity: 1 },
          { productId: CHAIR, quantity: 1 },
          { productId: TABLE, quantity: 1 },
        ]),
      ),
    ).toBe(
      hashOrderRequest(
        request([
          { productId: CHAIR, quantity: 1 },
          { productId: TABLE, quantity: 2 },
        ]),
      ),
    );
  });

  it('differs when a quantity differs', () => {
    expect(
      hashOrderRequest(request([{ productId: CHAIR, quantity: 1 }])),
    ).not.toBe(hashOrderRequest(request([{ productId: CHAIR, quantity: 2 }])));
  });
});

describe('formatOrderNumber', () => {
  it('pads the number to six digits after the prefix', () => {
    expect(formatOrderNumber(123)).toBe('FEN-000123');
  });

  it('keeps numbers longer than the padding', () => {
    expect(formatOrderNumber(1_234_567)).toBe('FEN-1234567');
  });
});

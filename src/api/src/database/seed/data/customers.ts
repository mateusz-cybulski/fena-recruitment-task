import type {
  CountryCode,
  CurrencyCode,
  ProductCategory,
} from '@src/settings.js';

type SeedDiscountCoupon = {
  code: string;
  expired: boolean;
  discountPercentage: number;
  category: ProductCategory | null;
};

type SeedCustomer = {
  id: string;
  name: string;
  email: string;
  deliveryCountry: CountryCode;
  orderCurrency: CurrencyCode;
  completedOrdersCount: number;
  abandonedOrdersCount: number;
  discountCoupons: SeedDiscountCoupon[];
};

export const SEED_CUSTOMERS: SeedCustomer[] = [
  {
    id: '93601d26-b482-4f18-98f1-90612ccaf85d',
    name: 'Alice Smith',
    email: 'alice@example.com',
    deliveryCountry: 'GB',
    orderCurrency: 'GBP',
    completedOrdersCount: 2,
    abandonedOrdersCount: 0,
    discountCoupons: [
      {
        code: 'WELCOME10',
        expired: false,
        discountPercentage: 10,
        category: null,
      },
      {
        code: 'FURNITURE20',
        expired: false,
        discountPercentage: 20,
        category: 'furniture',
      },
      {
        code: 'SPRING15',
        expired: true,
        discountPercentage: 15,
        category: null,
      },
      {
        code: 'FREEORDER',
        expired: false,
        discountPercentage: 100,
        category: null,
      },
    ],
  },
  {
    id: '1af40cef-8a29-4e55-a2c5-54fd074269d8',
    name: 'Seán Murphy',
    email: 'sean@example.com',
    deliveryCountry: 'IE',
    orderCurrency: 'EUR',
    completedOrdersCount: 0,
    abandonedOrdersCount: 1,
    discountCoupons: [
      {
        code: 'ELECTRONICS15',
        expired: false,
        discountPercentage: 15,
        category: 'electronics',
      },
      { code: 'SUMMER5', expired: true, discountPercentage: 5, category: null },
    ],
  },
  {
    id: '0347cbe7-19c2-4897-8a1a-87c8dbb1e653',
    name: 'Olivia Brown',
    email: 'olivia@example.com',
    deliveryCountry: 'GB',
    orderCurrency: 'EUR',
    completedOrdersCount: 1,
    abandonedOrdersCount: 0,
    discountCoupons: [
      {
        code: 'WELCOME10',
        expired: false,
        discountPercentage: 10,
        category: null,
      },
    ],
  },
  {
    id: '7283072a-f696-4946-8653-4606b6819d39',
    name: 'Niamh Kelly',
    email: 'niamh@example.com',
    deliveryCountry: 'IE',
    orderCurrency: 'EUR',
    completedOrdersCount: 3,
    abandonedOrdersCount: 1,
    discountCoupons: [],
  },
];

import type { ProductCategory } from '@src/settings.js';

type SeedProduct = {
  id: string;
  name: string;
  shortDescription: string;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  category: ProductCategory | null;
  priceList: { gbpMinor?: number; eurMinor?: number };
};

export const SEED_PRODUCTS: SeedProduct[] = [
  {
    id: '7a334708-4318-4059-b604-8d543ce95a77',
    name: 'Oak dining table',
    shortDescription: 'Solid oak table for six, 180 × 90 cm.',
    inStock: 5,
    allowSellingWhenOutOfStock: false,
    category: 'furniture',
    priceList: { gbpMinor: 49_900, eurMinor: 57_900 },
  },
  {
    id: '4013b5b5-8001-4f61-8325-ee1850460a22',
    name: 'Ergonomic office chair',
    shortDescription: 'Adjustable lumbar support and armrests.',
    inStock: 2,
    allowSellingWhenOutOfStock: true,
    category: 'furniture',
    priceList: { gbpMinor: 18_900, eurMinor: 21_900 },
  },
  {
    id: 'c0bb26b1-daaf-4ad6-88e6-42aab9b2b819',
    name: 'Standing desk',
    shortDescription: 'Electric height adjustment, 140 × 70 cm.',
    inStock: 0,
    allowSellingWhenOutOfStock: false,
    category: 'furniture',
    priceList: { gbpMinor: 34_900, eurMinor: 39_900 },
  },
  {
    id: 'c38a32a6-2d56-4fd8-8fc5-d8799c352bb7',
    name: 'Walnut bookshelf',
    shortDescription: 'Five shelves, made to order.',
    inStock: 0,
    allowSellingWhenOutOfStock: true,
    category: 'furniture',
    priceList: { gbpMinor: 12_900, eurMinor: 14_900 },
  },
  {
    id: 'c656c2db-e505-4af5-98f1-e3c87a912fb9',
    name: 'Wireless headphones',
    shortDescription: 'Noise cancelling, 30 hours of battery.',
    inStock: 25,
    allowSellingWhenOutOfStock: false,
    category: 'electronics',
    priceList: { gbpMinor: 7_999, eurMinor: 9_299 },
  },
  {
    id: '0d0494d1-321a-4ea6-940d-2995645a2952',
    name: '27-inch monitor',
    shortDescription: '4K IPS display with USB-C.',
    inStock: 1,
    allowSellingWhenOutOfStock: false,
    category: 'electronics',
    priceList: { gbpMinor: 22_900, eurMinor: 26_500 },
  },
  {
    id: '460536ba-6d6f-437d-86c1-6749dee89c1f',
    name: 'USB-C docking station',
    shortDescription:
      'Two displays, Ethernet and 100 W charging. UK plug only.',
    inStock: 40,
    allowSellingWhenOutOfStock: false,
    category: 'electronics',
    priceList: { gbpMinor: 8_999 },
  },
  {
    id: '68caeb1b-4dfb-457d-85f7-72222c39e5c8',
    name: 'Gift wrapping',
    shortDescription: 'Recycled paper and a handwritten card.',
    inStock: 1_000,
    allowSellingWhenOutOfStock: false,
    category: null,
    priceList: { gbpMinor: 499, eurMinor: 599 },
  },
  {
    id: 'b5ad2712-7dcd-4687-8d17-a03372814dd5',
    name: 'Irish wool throw',
    shortDescription: 'Woven in Donegal. Sold in Ireland only.',
    inStock: 15,
    allowSellingWhenOutOfStock: false,
    category: null,
    priceList: { eurMinor: 6_900 },
  },
];

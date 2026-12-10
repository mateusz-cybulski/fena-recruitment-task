import request from 'supertest';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { Product } from '@src/products/product.entity.js';
import { SEED_PRODUCTS } from '@src/database/seed/data/products.js';
import { seedDatabase } from '@src/database/seed/seed.js';
import { createTestApp } from './support/test-app.js';

let testApp: Awaited<ReturnType<typeof createTestApp>> | undefined;

const app = () => {
  if (!testApp) throw new Error('The application was not set up');
  return testApp.app;
};

const productListSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      id: z.uuid(),
      name: z.string(),
      shortDescription: z.string(),
      category: z.string().nullable(),
      inStock: z.int(),
      allowSellingWhenOutOfStock: z.boolean(),
      prices: z.array(
        z.strictObject({ currency: z.string(), netAmountMinor: z.int() }),
      ),
    }),
  ),
});
type ListedProduct = z.infer<typeof productListSchema>['items'][number];

const listProducts = async () => {
  const response = await request(app().getHttpServer())
    .get('/products')
    .expect(200);
  return productListSchema.parse(response.body).items;
};

const productNamed = (products: ListedProduct[], name: string) => {
  const product = products.find((candidate) => candidate.name === name);
  if (!product) throw new Error(`No product named ${name}`);
  return product;
};

beforeAll(async () => {
  testApp = await createTestApp();
  await seedDatabase(app().get(DataSource));
});

afterAll(async () => {
  await testApp?.close();
});

describe('GET /products', () => {
  it('lists every product by name', async () => {
    const products = await listProducts();
    expect(products.map((product) => product.name)).toEqual(
      SEED_PRODUCTS.map((product) => product.name).sort(),
    );
  });

  it('returns a product with its prices in every currency', async () => {
    expect(
      productNamed(await listProducts(), 'Ergonomic office chair'),
    ).toEqual({
      id: '4013b5b5-8001-4f61-8325-ee1850460a22',
      name: 'Ergonomic office chair',
      shortDescription: 'Adjustable lumbar support and armrests.',
      category: 'furniture',
      inStock: 2,
      allowSellingWhenOutOfStock: true,
      prices: [
        { currency: 'EUR', netAmountMinor: 21_900 },
        { currency: 'GBP', netAmountMinor: 18_900 },
      ],
    });
  });

  it('leaves out the currencies a product is not sold in', async () => {
    const products = await listProducts();
    expect(productNamed(products, 'USB-C docking station').prices).toEqual([
      { currency: 'GBP', netAmountMinor: 8_999 },
    ]);
    expect(productNamed(products, 'Irish wool throw').prices).toEqual([
      { currency: 'EUR', netAmountMinor: 6_900 },
    ]);
  });

  it('shows no stock, not a negative count, after backorders', async () => {
    await app()
      .get(DataSource)
      .getRepository(Product)
      .update({ name: 'Walnut bookshelf' }, { inStock: -3 });
    expect(productNamed(await listProducts(), 'Walnut bookshelf').inStock).toBe(
      0,
    );
  });
});

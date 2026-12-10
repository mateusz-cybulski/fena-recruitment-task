import type { ProductDto } from './product.dto.js';
import type { Product } from './product.entity.js';

export function toProductDto(product: Product): ProductDto {
  if (!product.prices) {
    throw new Error(`Prices of product ${product.id} were not loaded`);
  }
  return {
    id: product.id,
    name: product.name,
    shortDescription: product.shortDescription,
    category: product.category,
    inStock: Math.max(product.inStock, 0),
    allowSellingWhenOutOfStock: product.allowSellingWhenOutOfStock,
    prices: product.prices.map((price) => ({
      currency: price.currency,
      netAmountMinor: price.netAmountMinor,
    })),
  };
}

import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { columnIn } from '@src/database/check-constraint.js';
import {
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
  TEXT_LIMIT,
} from '@src/settings.js';
import { Product } from './product.entity.js';

@Entity()
@Check('product_price_currency', columnIn('currency', SUPPORTED_CURRENCY_CODES))
@Check('product_price_amount', `"net_amount_minor" >= 0`)
export class ProductPrice {
  @PrimaryColumn({ type: 'uuid' })
  productId: string;

  @PrimaryColumn({ type: 'varchar', length: TEXT_LIMIT.currencyCode })
  currency: CurrencyCode;

  @ManyToOne(() => Product, (product) => product.prices, {
    onDelete: 'CASCADE',
  })
  @JoinColumn()
  product?: Relation<Product>;

  @Column({ type: 'integer' })
  netAmountMinor: number;
}

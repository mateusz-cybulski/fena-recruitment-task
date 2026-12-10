import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { columnIn } from '#src/database/check-constraint.js';
import {
  PRODUCT_CATEGORY_VALUES,
  type ProductCategory,
  TEXT_LIMIT,
} from '#src/settings.js';
import { ProductPrice } from './product-price.entity.js';

@Entity()
@Check(
  'product_category',
  `"category" IS NULL OR ${columnIn('category', PRODUCT_CATEGORY_VALUES)}`,
)
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: TEXT_LIMIT.productName })
  name: string;

  @Column({ type: 'varchar', length: TEXT_LIMIT.productDescription })
  shortDescription: string;

  // Goes below zero on purpose: units sold on backorder (allowSellingWhenOutOfStock).
  @Column({ type: 'integer' })
  inStock: number;

  @Column({ type: 'boolean', default: false })
  allowSellingWhenOutOfStock: boolean;

  @Column({ type: 'varchar', length: TEXT_LIMIT.category, nullable: true })
  category: ProductCategory | null;

  @OneToMany(() => ProductPrice, (price) => price.product)
  prices?: Relation<ProductPrice[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

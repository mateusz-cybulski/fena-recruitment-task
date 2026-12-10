import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  type Relation,
} from 'typeorm';
import { Product } from '#src/products/product.entity.js';
import { columnIn } from '#src/database/check-constraint.js';
import {
  PRODUCT_CATEGORY_VALUES,
  type ProductCategory,
  TEXT_LIMIT,
} from '#src/settings.js';
import { Order } from './order.entity.js';

@Entity()
@Unique('order_line_order_product', ['orderId', 'productId'])
@Check('order_line_quantity', `"quantity" > 0`)
@Check(
  'order_line_amounts',
  `"unit_net_price_minor" >= 0 AND "net_amount_minor" = "unit_net_price_minor" * "quantity"
    AND "discount_amount_minor" BETWEEN 0 AND "net_amount_minor"`,
)
@Check(
  'order_line_product_category',
  `"product_category" IS NULL OR ${columnIn('product_category', PRODUCT_CATEGORY_VALUES)}`,
)
export class OrderLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, (order) => order.lines, { onDelete: 'CASCADE' })
  @JoinColumn()
  order?: Relation<Order>;

  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn()
  product?: Relation<Product>;

  @Column({ type: 'varchar', length: TEXT_LIMIT.productName })
  productName: string;

  @Column({ type: 'varchar', length: TEXT_LIMIT.category, nullable: true })
  productCategory: ProductCategory | null;

  @Column({ type: 'integer' })
  quantity: number;

  @Column({ type: 'integer' })
  unitNetPriceMinor: number;

  @Column({ type: 'integer' })
  netAmountMinor: number;

  @Column({ type: 'integer' })
  discountAmountMinor: number;
}

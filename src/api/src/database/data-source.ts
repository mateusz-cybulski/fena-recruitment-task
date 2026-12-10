import { DataSource, type DataSourceOptions } from 'typeorm';
import { ENTITY_CLASSES } from './entities.js';
import { CreateOrdersSchema1796922096786 } from './migrations/1796922096786-CreateOrdersSchema.js';
import { PaymentAttempts1796943306165 } from './migrations/1796943306165-PaymentAttempts.js';
import { SnakeNamingStrategy } from './snake-naming.strategy.js';

// Entities and migrations are listed as classes, not globs: globs break under Vitest.
export const createDataSourceOptions = (
  url = process.env.DATABASE_URL,
): DataSourceOptions => ({
  type: 'postgres',
  url,
  entities: ENTITY_CLASSES,
  migrations: [CreateOrdersSchema1796922096786, PaymentAttempts1796943306165],
  namingStrategy: new SnakeNamingStrategy(),
  synchronize: false,
  uuidExtension: 'pgcrypto',
  installExtensions: false,
});

export default new DataSource(createDataSourceOptions());

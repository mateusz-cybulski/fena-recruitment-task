import { createLogger } from '../../logger.js';
import dataSource from '../data-source.js';
import { seedDatabase } from './seed.js';

await dataSource.initialize();
try {
  await seedDatabase(dataSource);
  createLogger().log('Initial data is in place', 'Seed');
} finally {
  await dataSource.destroy();
}

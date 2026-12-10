import dataSource from '../data-source.js';
import { seedDatabase } from './seed.js';

await dataSource.initialize();
try {
  await seedDatabase(dataSource);
  console.log('Initial data is in place');
} finally {
  await dataSource.destroy();
}

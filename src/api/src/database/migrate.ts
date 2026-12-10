// Runs before the API and the worker start. Several instances may start together:
// the advisory lock lets one apply the migrations while the others wait.
import { createLogger } from '@src/logger.js';
import dataSource from './data-source.js';

const MIGRATION_LOCK_KEY = 727_001;

await dataSource.initialize();
const queryRunner = dataSource.createQueryRunner();
try {
  await queryRunner.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
  const applied = await dataSource.runMigrations({ transaction: 'each' });
  createLogger().log(`Applied ${applied.length} migration(s)`, 'Migrations');
} finally {
  await queryRunner.query('SELECT pg_advisory_unlock($1)', [
    MIGRATION_LOCK_KEY,
  ]);
  await queryRunner.release();
  await dataSource.destroy();
}

import { DataSource } from 'typeorm';
import { createDataSourceOptions } from '../../src/database/data-source.js';

// Each test file gets its own database: Vitest runs files in parallel.
export async function createTestDatabase() {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) {
    throw new Error('DATABASE_URL must point at a PostgreSQL database the tests may create databases from');
  }
  const databaseName = `test_${crypto.randomUUID().replaceAll('-', '')}`;
  const url = adminUrl.replace(/\/[^/?]+(\?|$)/, `/${databaseName}$1`);

  const admin = await new DataSource({ type: 'postgres', url: adminUrl }).initialize();
  await admin.query(`CREATE DATABASE "${databaseName}"`);

  const migrator = await new DataSource(createDataSourceOptions(url)).initialize();
  await migrator.runMigrations();
  await migrator.destroy();

  return {
    url,
    async drop() {
      await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
      await admin.destroy();
    },
  };
}

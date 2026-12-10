import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '@src/app.module.js';
import { configureApp } from '@src/configure-app.js';
import { readEnvironment } from '@src/environment.js';
import { createTestDatabase } from './test-database.js';

export async function createTestApp() {
  const testDatabase = await createTestDatabase();
  const originalDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = testDatabase.url;
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app, readEnvironment());
  await app.init();

  return {
    app,
    async close() {
      await app.close();
      process.env.DATABASE_URL = originalDatabaseUrl;
      await testDatabase.drop();
    },
  };
}

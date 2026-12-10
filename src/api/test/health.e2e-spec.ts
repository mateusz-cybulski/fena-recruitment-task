import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { readEnvironment } from '../src/environment.js';
import { createTestDatabase } from './support/test-database.js';

let openApp: NestExpressApplication | undefined;
let testDatabase: Awaited<ReturnType<typeof createTestDatabase>> | undefined;
const originalDatabaseUrl = process.env.DATABASE_URL;

const app = () => {
  if (!openApp) throw new Error('The application was not set up');
  return openApp;
};

beforeAll(async () => {
  testDatabase = await createTestDatabase();
  process.env.DATABASE_URL = testDatabase.url;
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  openApp = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(openApp, readEnvironment());
  await openApp.init();
});

afterAll(async () => {
  await openApp?.close();
  process.env.DATABASE_URL = originalDatabaseUrl;
  await testDatabase?.drop();
});

describe('GET /health', () => {
  it('answers ok while the process is up', async () => {
    await request(app().getHttpServer())
      .get('/health')
      .expect(200, { status: 'ok' });
  });
});

describe('GET /ready', () => {
  it('answers ok when the test database is reachable', async () => {
    await request(app().getHttpServer())
      .get('/ready')
      .expect(200, { status: 'ok' });
    const [{ name }] = await app()
      .get(DataSource)
      .query<[{ name: string }]>('SELECT current_database() AS name');
    expect(name).toMatch(/^test_/);
  });
});

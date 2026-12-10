import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { createTestDatabase } from './support/test-database.js';

let app: INestApplication;
let testDatabase: Awaited<ReturnType<typeof createTestDatabase>>;
const originalDatabaseUrl = process.env.DATABASE_URL;

beforeAll(async () => {
  testDatabase = await createTestDatabase();
  process.env.DATABASE_URL = testDatabase.url;
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  await app.init();
});

afterAll(async () => {
  await app?.close();
  process.env.DATABASE_URL = originalDatabaseUrl;
  await testDatabase?.drop();
});

describe('GET /health', () => {
  it('answers ok from the test database', async () => {
    await request(app.getHttpServer()).get('/health').expect(200, { status: 'ok' });
    const [{ name }] = await app.get(DataSource).query('SELECT current_database() AS name');
    expect(name).toMatch(/^test_/);
  });
});

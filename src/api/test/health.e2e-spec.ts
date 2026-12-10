import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from './support/test-app.js';

let testApp: Awaited<ReturnType<typeof createTestApp>> | undefined;

const app = () => {
  if (!testApp) throw new Error('The application was not set up');
  return testApp.app;
};

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp?.close();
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

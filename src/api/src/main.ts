import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Server } from 'node:http';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import { readEnvironment } from './environment.js';
import { createLogger } from './logger.js';

const KEEP_ALIVE_TIMEOUT_MILLISECONDS = 65_000;

const environment = readEnvironment();
const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  logger: createLogger(),
});
configureApp(app, environment);

// Longer than the load balancer's idle timeout, or it reuses a connection Node already closed (502).
(app.getHttpServer() as Server).keepAliveTimeout =
  KEEP_ALIVE_TIMEOUT_MILLISECONDS;

await app.listen(environment.PORT, '0.0.0.0');

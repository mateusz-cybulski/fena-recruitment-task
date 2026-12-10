import { NestFactory } from '@nestjs/core';
import { readEnvironment } from './environment.js';
import { createLogger } from './logger.js';
import { WorkerModule } from './worker.module.js';

readEnvironment();
const app = await NestFactory.createApplicationContext(WorkerModule, {
  logger: createLogger(),
});
app.enableShutdownHooks();

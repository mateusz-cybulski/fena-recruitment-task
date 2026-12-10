import { NestFactory } from '@nestjs/core';
import { readEnvironment } from './environment.js';
import { WorkerModule } from './worker.module.js';

readEnvironment();
const app = await NestFactory.createApplicationContext(WorkerModule);
app.enableShutdownHooks();

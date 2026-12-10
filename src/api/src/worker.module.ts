import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { JobRunner } from './worker/job-runner.service.js';
import { POLLING_JOBS, type PollingJob } from './worker/polling-job.js';

@Module({
  imports: [DatabaseModule],
  providers: [JobRunner, { provide: POLLING_JOBS, useValue: [] satisfies PollingJob[] }],
})
export class WorkerModule {}

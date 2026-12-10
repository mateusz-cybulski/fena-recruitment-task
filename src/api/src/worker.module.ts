import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { PaymentExpiryJob } from './payments/payment-expiry.job.js';
import { JobRunner } from './worker/job-runner.service.js';
import { POLLING_JOBS, type PollingJob } from './worker/polling-job.js';

@Module({
  imports: [DatabaseModule],
  providers: [
    JobRunner,
    PaymentExpiryJob,
    {
      provide: POLLING_JOBS,
      useFactory: (paymentExpiry: PaymentExpiryJob): PollingJob[] => [
        paymentExpiry,
      ],
      inject: [PaymentExpiryJob],
    },
  ],
})
export class WorkerModule {}

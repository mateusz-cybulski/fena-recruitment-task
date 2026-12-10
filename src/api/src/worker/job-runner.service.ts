import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { POLLING_JOBS, type PollingJob } from './polling-job.js';

const KEEP_ALIVE_INTERVAL_MILLISECONDS = 2 ** 30;

@Injectable()
export class JobRunner implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(JobRunner.name);
  private readonly timers = new Set<NodeJS.Timeout>();
  private readonly runningJobs = new Set<Promise<void>>();
  private keepAlive: NodeJS.Timeout | undefined;
  private stopping = false;

  constructor(@Inject(POLLING_JOBS) private readonly jobs: PollingJob[]) {}

  onApplicationBootstrap() {
    // With no job scheduled yet, nothing else would keep the process alive.
    this.keepAlive = setInterval(() => undefined, KEEP_ALIVE_INTERVAL_MILLISECONDS);
    for (const job of this.jobs) {
      this.scheduleNext(job);
    }
    this.logger.log(`Worker started with ${this.jobs.length} job(s): ${this.jobs.map((job) => job.name).join(', ') || 'none'}`);
  }

  async onApplicationShutdown() {
    this.stopping = true;
    for (const timer of this.timers) {
      clearTimeout(timer);
    }
    this.timers.clear();
    clearInterval(this.keepAlive);
    await Promise.all(this.runningJobs);
  }

  private scheduleNext(job: PollingJob) {
    if (this.stopping) {
      return;
    }
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      const running = this.runOnce(job);
      this.runningJobs.add(running);
      void running.finally(() => {
        this.runningJobs.delete(running);
        this.scheduleNext(job);
      });
    }, job.intervalMilliseconds);
    this.timers.add(timer);
  }

  private async runOnce(job: PollingJob) {
    try {
      await job.run();
    } catch (error) {
      this.logger.error(`Job ${job.name} failed`, error instanceof Error ? error.stack : String(error));
    }
  }
}

import { JobRunner } from './job-runner.service.js';
import type { PollingJob } from './polling-job.js';

const INTERVAL_MILLISECONDS = 1_000;

const createJob = (implementation: () => Promise<void>) => {
  const run = vi.fn<() => Promise<void>>(implementation);
  const job: PollingJob = { name: 'test-job', intervalMilliseconds: INTERVAL_MILLISECONDS, run };
  return { job, run };
};

describe('JobRunner', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs each job after its interval, again after the previous run finishes', async () => {
    const { job, run } = createJob(async () => undefined);
    const runner = new JobRunner([job]);
    runner.onApplicationBootstrap();

    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(INTERVAL_MILLISECONDS);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(INTERVAL_MILLISECONDS);
    expect(run).toHaveBeenCalledTimes(2);

    await runner.onApplicationShutdown();
  });

  it('keeps running a job after one of its runs fails', async () => {
    let calls = 0;
    const { job, run } = createJob(async () => {
      calls += 1;
      if (calls === 1) throw new Error('temporary failure');
    });
    const runner = new JobRunner([job]);
    runner.onApplicationBootstrap();

    await vi.advanceTimersByTimeAsync(INTERVAL_MILLISECONDS * 2);
    expect(run).toHaveBeenCalledTimes(2);

    await runner.onApplicationShutdown();
  });

  it('waits for a running job on shutdown and schedules nothing after it', async () => {
    let finishRun: () => void = () => undefined;
    const { job, run } = createJob(() => new Promise<void>((resolve) => (finishRun = resolve)));
    const runner = new JobRunner([job]);
    runner.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(INTERVAL_MILLISECONDS);

    let shutDown = false;
    const shutdown = runner.onApplicationShutdown().then(() => (shutDown = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(shutDown).toBe(false);

    finishRun();
    await shutdown;
    await vi.advanceTimersByTimeAsync(INTERVAL_MILLISECONDS * 3);
    expect(run).toHaveBeenCalledTimes(1);
  });
});

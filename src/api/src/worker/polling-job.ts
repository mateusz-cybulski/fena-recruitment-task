export interface PollingJob {
  readonly name: string;
  readonly intervalMilliseconds: number;
  run(): Promise<void>;
}

export const POLLING_JOBS = Symbol('POLLING_JOBS');

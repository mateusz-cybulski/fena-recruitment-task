import { ConsoleLogger } from '@nestjs/common';

export const createLogger = () =>
  new ConsoleLogger({
    json: true,
    logLevels: ['log', 'warn', 'error', 'fatal'],
  });

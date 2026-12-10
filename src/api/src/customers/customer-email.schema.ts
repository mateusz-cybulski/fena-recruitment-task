import { z } from 'zod';
import { TEXT_LIMIT } from '@src/settings.js';

export const customerEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(TEXT_LIMIT.email));

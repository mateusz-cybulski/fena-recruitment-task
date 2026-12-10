import { ORDER_NUMBER_FORMAT } from '@src/settings.js';

export const formatOrderNumber = (number: number) =>
  `${ORDER_NUMBER_FORMAT.prefix}${String(number).padStart(ORDER_NUMBER_FORMAT.digits, '0')}`;

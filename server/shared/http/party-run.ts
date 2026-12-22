import { ApiError, invalid } from './index';

export function readRun(value: unknown) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 2147483647) {
    invalid('Проверьте номер прогона. Обновите страницу.');
  }
  return value;
}

export function requireRun(current: number, expected: number) {
  if (current !== expected) throw new ApiError(409, 'Прогон изменился. Обновите страницу.');
}

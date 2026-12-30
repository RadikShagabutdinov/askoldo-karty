import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export class ApiError extends Error {
  constructor(readonly status: ContentfulStatusCode, message: string, readonly retryAfter?: number, readonly code?: string) {
    super(message);
  }
}

export const uuidPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export function invalid(message: string): never { throw new ApiError(400, message); }

export function readVersion(value: unknown) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 2147483647) {
    invalid('Обновите страницу, чтобы получить текущую версию записи.');
  }
  return value;
}

export function uuid(value: unknown) {
  if (typeof value !== 'string' || !uuidPattern.test(value)) invalid('Некорректный идентификатор записи.');
  return value.toLowerCase();
}

export function field(value: unknown, label: string, required = false, max = 32000) {
  if (typeof value !== 'string' || value.length > max || value.includes('\0') || (required && !value.trim())) {
    invalid('Проверьте поле «' + label + '».');
  }
  return value;
}

export function digits(value: unknown, label: string) {
  const number = field(value, label, true, 32);
  if (!/^\d+$/.test(number)) invalid('В поле «' + label + '» нужны цифры.');
  return number;
}

export function readTrackUrl(value: unknown) {
  const url = field(value, 'Ссылка на песню', false, 2048).trim();
  if (!url) return null;
  if (!URL.canParse(url) || !['https:', 'http:'].includes(new URL(url).protocol)) {
    invalid('Укажите ссылку HTTP или HTTPS.');
  }
  return url;
}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Проверьте данные формы.');
  return value as Record<string, unknown>;
}

export async function form(c: Context) {
  return object(await c.req.json().catch(() => null));
}

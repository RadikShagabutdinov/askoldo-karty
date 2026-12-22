import type { Context } from 'hono';
import { form, invalid, object } from '@server/shared/http';

export async function mediaForm(c: Context) {
  const files = new Map<string, File>();
  if (!c.req.header('Content-Type')?.startsWith('multipart/form-data;')) return { body: await form(c), files };
  const data = await c.req.formData().catch(() => invalid('Проверьте файлы формы.'));
  const record = data.get('record');
  if (typeof record !== 'string' || record.length > 4 * 1024 * 1024) invalid('Проверьте данные формы.');
  let parsed: unknown;
  try { parsed = JSON.parse(record); } catch { invalid('Проверьте данные формы.'); }
  for (const [key, value] of data) {
    if (key === 'record') continue;
    if (typeof value === 'string' || files.has(key)) invalid('Проверьте файлы формы.');
    files.set(key, value);
  }
  return { body: object(parsed), files };
}

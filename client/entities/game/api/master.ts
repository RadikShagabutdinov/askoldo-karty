import { requestHttp } from '@/shared/api';

export const masterPartyApi = '/api/admin/party';
export const masterSessionEnded = 'master-session-ended';

export async function masterRequest<T>(url: string, data?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await requestHttp(url, data, AbortSignal.timeout(data instanceof FormData ? 180000 : 10000));
  } catch {
    throw new Error('Не удалось связаться с сервером. Проверьте соединение и повторите.');
  }
  if (response.status === 204) return undefined as T;
  if (response.status === 401) window.dispatchEvent(new Event(masterSessionEnded));
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw Object.assign(new Error(result?.error || 'Не удалось получить ответ сервера. Повторите попытку.'),
      { status: response.status, incomplete: result?.incomplete });
  }
  return result;
}

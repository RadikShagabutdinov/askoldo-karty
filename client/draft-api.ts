export type Party = { id: string; name: string; startedAt: string | null };
export type Character = { id: string; number: string; trait1: string; trait2: string; hasCode: boolean; version: number };
export type Memory = { id: string; characterId: string; kind: 'item' | 'free'; name: string; hint: string;
  body: string; itemNumber: string | null; openedAt: string | null; version: number };
export type Scene = { id: string; name: string; version: number };
export type Member = { characterId: string; sceneId: string; hint: string; body: string; version: number };
export type Draft = Party & { people: Character[]; memories: Memory[]; scenes: Scene[]; members: Member[] };

export const endpoint = '/api/admin/parties';
export async function request<T>(url: string, data?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, data === undefined ? { signal: AbortSignal.timeout(10000) } : {
      signal: AbortSignal.timeout(10000),
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    });
  } catch {
    throw new Error('Не удалось связаться с сервером. Проверьте соединение и повторите.');
  }
  if (response.status === 401) window.dispatchEvent(new Event('master-session-ended'));
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw Object.assign(new Error(result?.error || 'Не удалось получить ответ сервера. Повторите попытку.'),
      { status: response.status, incomplete: result?.incomplete });
  }
  return result;
}

export function go(path: string) { location.hash = path; }
export function partyPath(id: string) { return '/parties/' + id; }

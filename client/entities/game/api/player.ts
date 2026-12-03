import { requestHttp } from '../../../shared/api';
import type { Card } from '../model/party';

function playerPartyApi(partyId: string) {
  return '/api/player/parties/' + encodeURIComponent(partyId);
}

export class PlayerConnectionError extends Error {}

async function playerRequest<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await requestHttp(path, body, AbortSignal.timeout(10000));
  } catch {
    throw new PlayerConnectionError('Не удалось связаться с сервером. Проверьте соединение.');
  }
  if (response.status === 204) return undefined as T;
  if (response.status === 401 && body === undefined) return null as T;
  const data = await response.json().catch(() => null);
  if (response.status >= 500 || !data) {
    throw new PlayerConnectionError(data?.error ?? 'Не удалось получить ответ сервера.');
  }
  if (!response.ok) throw new Error(data.error ?? 'Не удалось получить ответ сервера.');
  return data;
}

export function loadPlayerCard(partyId: string) {
  return playerRequest<Card | null>(playerPartyApi(partyId) + '/card');
}

export function loginPlayer(partyId: string, credentials: Record<string, unknown>) {
  return playerRequest<void>(playerPartyApi(partyId) + '/login', credentials);
}

export function logoutPlayer(partyId: string) {
  return playerRequest<void>(playerPartyApi(partyId) + '/logout', {});
}

export function openItem(partyId: string, entryId: string, run: number, pin: FormDataEntryValue | null) {
  return playerRequest<void>(playerPartyApi(partyId) + '/memories/' + entryId + '/open', { pin, run });
}

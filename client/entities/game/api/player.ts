import { requestHttp } from '@/shared/api';
import type { Card } from '@/entities/game/model/party';
import type { MusicAssociations } from '@/entities/game/model/character';
import { requiresConfirmation, type PlayerEntry } from '@/entities/game/model/memory';

export const playerApi = '/api/player';

export class PlayerConnectionError extends Error {}
export class PlayerMemoryWaitError extends Error {}
export class PlayerConflictError extends Error {}

async function playerRequest<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await requestHttp(path, body, AbortSignal.timeout(10000));
  } catch {
    throw new PlayerConnectionError('Не удалось связаться с сервером. Проверьте соединение.');
  }
  if (response.status === 204) return undefined as T;
  if (response.status === 401 && path === playerApi + '/card') return null as T;
  const data = await response.json().catch(() => null);
  if (response.status >= 500 || !data) {
    throw new PlayerConnectionError(data?.error ?? 'Не удалось получить ответ сервера.');
  }
  if (response.status === 409 && data.code === 'memory_wait') throw new PlayerMemoryWaitError(data.error);
  if (response.status === 409) throw new PlayerConflictError(data.error);
  if (!response.ok) throw new Error(data.error ?? 'Не удалось получить ответ сервера.');
  return data;
}

export function loadPlayerCard() {
  return playerRequest<Card | null>(playerApi + '/card');
}

export function loadLoginNumbers() {
  return playerRequest<string[]>(playerApi + '/characters');
}

export function loginPlayer(credentials: Record<string, unknown>) {
  return playerRequest<void>(playerApi + '/login', credentials);
}

export function logoutPlayer() {
  return playerRequest<void>(playerApi + '/logout', {});
}

export function openItem(entryId: string, run: number, pin: FormDataEntryValue | null) {
  return playerRequest<void>(playerApi + '/memories/' + entryId + '/open', { pin, run });
}

export function openEntry(kind: Exclude<PlayerEntry['kind'], 'item'>, entryId: string, run: number, version: number) {
  return playerRequest<void>(playerApi + '/entries/' + kind + '/' + entryId + '/open', {
    run, version, ...(requiresConfirmation(kind) && { confirmed: true })
  });
}

export function viewEntry(kind: PlayerEntry['kind'], entryId: string, run: number, version: number) {
  return playerRequest<void>(playerApi + '/entries/' + kind + '/' + entryId + '/view', { run, version });
}

export function acknowledgeCompletion(run: number) {
  return playerRequest<void>(playerApi + '/completion-message/read', { run });
}

export function saveMusicAssociations(run: number, entryId: string, values: MusicAssociations) {
  const { associationVersion, characterVersion, associationUrl1, associationUrl2 } = values;
  return playerRequest<MusicAssociations>(playerApi + '/entries/free/' + entryId + '/music-associations', {
    run, associationVersion, characterVersion, associationUrl1, associationUrl2
  });
}

// XHR exposes upload progress even when the browser streams the file from disk.
export function uploadVideo(run: number, file: File, progress: (percent: number) => void, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', playerApi + '/video?run=' + run);
    request.responseType = 'json';
    request.timeout = 15 * 60 * 1000;
    request.setRequestHeader('Content-Type', 'application/octet-stream');
    request.setRequestHeader('X-Askoldo-Upload', '1');
    request.upload.onprogress = event => progress(Math.min(100, Math.floor(event.loaded * 100 / file.size)));
    request.onload = () => {
      if (request.status === 202) resolve();
      else reject(new Error(request.response?.error || 'Не удалось отправить видео. Повторите попытку.'));
    };
    request.onerror = request.ontimeout = () => reject(new PlayerConnectionError('Загрузка прервалась. Проверьте соединение и повторите.'));
    request.onabort = () => reject(signal.reason);
    signal.addEventListener('abort', () => request.abort(), { once: true });
    request.send(file);
  });
}

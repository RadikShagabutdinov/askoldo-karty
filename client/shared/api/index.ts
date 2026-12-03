export function requestHttp(path: string, body?: unknown, signal?: AbortSignal) {
  return fetch(path, body === undefined ? { signal } : {
    signal,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

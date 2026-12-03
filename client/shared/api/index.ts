export function requestHttp(path: string, body?: unknown, signal?: AbortSignal) {
  return fetch(path, body === undefined ? { signal } : {
    signal,
    method: 'POST',
    headers: body instanceof FormData ? { 'X-Askoldo-Upload': '1' } : { 'Content-Type': 'application/json' },
    body: body instanceof FormData ? body : JSON.stringify(body)
  });
}

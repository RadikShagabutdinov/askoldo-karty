import { mkdir, open, unlink } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { ApiError, invalid } from '@server/shared/http';
import { mediaDirectory, mediaPath } from '@server/shared/media';

export { startVideoWorker, wakeVideoWorker } from './video-worker';

const uploadLimit = 200 * 1024 * 1024;

function checkSize(size: number) {
  if (size > uploadLimit) throw new ApiError(413, 'Выберите видео до 200 МиБ.');
}

export async function saveVideoUpload(request: Request, sourceKey: string) {
  checkSize(Number(request.headers.get('Content-Length')));
  if (!request.body) invalid('Выберите непустое видео.');
  const path = mediaPath(sourceKey);
  await mkdir(mediaDirectory(), { recursive: true, mode: 0o700 });
  const handle = await open(path, 'wx', 0o600);
  const reader = request.body.getReader();
  try {
    let size = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      checkSize(size);
      await handle.writeFile(chunk.value);
    }
    if (!size) invalid('Выберите непустое видео.');
  } catch (error) {
    await unlink(path).catch(() => {}); // The media sweep also handles interrupted uploads.
    throw error;
  } finally {
    reader.releaseLock();
    await handle.close();
  }
}

function byteRange(range: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

export async function videoResponse(fileKey: string, range?: string | null) {
  const file = await open(mediaPath(fileKey), 'r').catch(error => {
    if (error.code === 'ENOENT') throw new ApiError(404, 'Видео не найдено.');
    throw error;
  });
  try {
    const { size } = await file.stat();
    const bounds = range ? byteRange(range, size) : { start: 0, end: size - 1 };
    const headers = new Headers({
      'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-store',
      'Content-Type': 'video/mp4', 'X-Content-Type-Options': 'nosniff'
    });
    if (!bounds) {
      await file.close();
      headers.set('Content-Range', 'bytes */' + size);
      return new Response(null, { status: 416, headers });
    }
    const { start, end } = bounds;
    if (range) headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
    headers.set('Content-Length', String(end - start + 1));
    const body = Readable.toWeb(file.createReadStream(bounds), {
      strategy: { highWaterMark: 2 }
    }) as ReadableStream<Uint8Array>;
    return new Response(body, { status: range ? 206 : 200, headers });
  } catch (error) {
    await file.close();
    throw error;
  }
}
